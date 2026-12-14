import { buildPac, validateEndpoint, parseFreeList, FREE_LIST_URLS } from './proxy.js';
import { probeTelegram } from './connection.js';

let search;
let searchController;

async function fetchProxies() {
  const lists = await Promise.allSettled(FREE_LIST_URLS.map(async url => {
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('Proxy list HTTP ' + response.status);
    return parseFreeList(await response.text());
  }));
  const unique = new Map();
  for (const list of lists) {
    if (list.status !== 'fulfilled') continue;
    for (const endpoint of list.value) {
      const parts = endpoint.host.split('.').map(Number);
      const [first, second] = parts;
      if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255) ||
        first === 0 || first === 10 || first === 127 || first >= 224 ||
        (first === 169 && second === 254) || (first === 172 && second >= 16 && second <= 31) ||
        (first === 192 && (second === 168 || second === 0)) || (first === 100 && second >= 64 && second <= 127) ||
        (first === 198 && (second === 18 || second === 19))) continue;
      unique.set(endpoint.host + ':' + endpoint.port, endpoint);
    }
  }
  if (!unique.size) throw new Error('Free lists unavailable or empty. Try again or enter your own proxy.');
  return [...unique.values()];
}

async function findWorkingProxy() {
  if (search?.running) throw new Error('A search is already running.');
  const previous = await getState();
  if (previous.connection?.status === 'testing') throw new Error('Wait for the current check.');
  const saved = await chrome.storage.local.get(['endpoint', 'activePac', 'connection']);
  const run = { running: true, tried: 0, total: 0, detail: 'Fetching two free proxy lists…' };
  search = run;
  searchController = new AbortController();
  try {
    const proxies = await fetchProxies();
    if (!run.running) return getState();
    for (let index = proxies.length - 1; index > 0; index--) {
      const random = Math.floor(Math.random() * (index + 1));
      [proxies[index], proxies[random]] = [proxies[random], proxies[index]];
    }
    run.total = Math.min(12, proxies.length);
    for (const endpoint of proxies.slice(0, run.total)) {
      if (!run.running) return getState();
      run.tried++;
      run.detail = 'Testing ' + run.tried + '/' + run.total + ': ' + endpoint.host + ':' + endpoint.port;
      await handleMessage({ type: 'enable', ...endpoint }, true);
      if (!run.running) {
        await chrome.proxy.settings.clear({ scope: 'regular_only' });
        await chrome.storage.local.remove(['activePac', 'connection']);
        return getState();
      }
      const state = await testConnection(searchController.signal);
      if (!run.running) return getState();
      if (state.connection?.status === 'passed') {
        run.detail = 'Working proxy found after ' + run.tried + ' attempts. Reload Telegram.';
        return state;
      }
      run.lastFailure = state.connection?.detail;
    }
    throw new Error('No candidate passed. Search again or enter your own server. Last failure: ' + (run.lastFailure || 'Connection unavailable.'));
  } catch (error) {
    if (run.running) {
      run.detail = error.message;
      const current = await getState();
      if (current.controlled || current.levelOfControl === 'controllable_by_this_extension') {
        if (previous.active) {
          await chrome.proxy.settings.set({ value: { mode: 'pac_script', pacScript: { data: saved.activePac, mandatory: true } }, scope: 'regular_only' });
          await chrome.storage.local.set(saved);
        } else {
          await chrome.proxy.settings.clear({ scope: 'regular_only' });
          await chrome.storage.local.remove(['activePac', 'connection']);
        }
      }
    }
  } finally {
    run.running = false;
  }
  return getState();
}

async function getState() {
  const [setting, saved] = await Promise.all([
    chrome.proxy.settings.get({ incognito: false }),
    chrome.storage.local.get(['endpoint', 'activePac', 'connection'])
  ]);
  const controlled = setting.levelOfControl === 'controlled_by_this_extension';
  const active = controlled && Boolean(saved.activePac) &&
    setting.value?.mode === 'pac_script' && setting.value.pacScript?.data === saved.activePac;
  let connection = active ? saved.connection : undefined;
  if (connection?.status === 'testing' && Date.now() - connection.startedAt > 30000) {
    connection = { ...connection, status: 'failed', detail: 'Check interrupted. Test again.' };
  }
  const badge = !active ? '' : connection?.status === 'passed' ? 'OK' : connection?.status === 'failed' ? 'FAIL' : connection?.status === 'testing' ? '…' : '?';
  await chrome.action.setBadgeText({ text: badge });
  await chrome.action.setBadgeBackgroundColor({ color: badge === 'OK' ? '#168b76' : badge === 'FAIL' ? '#be4444' : '#906522' });
  return { active, controlled, endpoint: saved.endpoint, connection, search, levelOfControl: setting.levelOfControl };
}

async function testConnection(signal) {
  const state = await getState();
  if (!state.active) throw new Error('Enable a proxy before testing.');
  if (state.connection?.status === 'testing') throw new Error('A check is already running.');
  const connection = { id: crypto.randomUUID(), status: 'testing', startedAt: Date.now() };
  await chrome.storage.local.set({ connection });
  await getState();
  let result;
  try {
    const probe = await probeTelegram(signal);
    result = { ...connection, ...probe, status: 'passed', checkedAt: Date.now(),
      detail: 'Telegram page and DC2 WebSocket reached. Reload Telegram. Message sync, other data centers and calls still need checking.' };
  } catch (error) {
    result = { ...connection, status: 'failed', stage: error.stage, checkedAt: Date.now(),
      detail: error.name === 'TimeoutError' || error.name === 'AbortError'
        ? 'No response within 12 seconds. Try another server.'
        : 'Telegram check failed. ' + error.message + ' Try another server.' };
  }
  const current = await getState();
  if (current.active && current.connection?.id === connection.id) {
    await chrome.storage.local.set({ connection: result });
  }
  return getState();
}

async function handleMessage(message, internal = false) {
  if (message.type === 'state') return getState();
  if (message.type === 'find') return findWorkingProxy();
  if (search?.running && !internal && !['disable', 'free-list'].includes(message.type)) throw new Error('Stop the search before changing the proxy.');
  if (message.type === 'test') return testConnection();
  if (message.type === 'enable') {
    const endpoint = validateEndpoint(message.host, message.port);
    const state = await getState();
    if (!['controllable_by_this_extension', 'controlled_by_this_extension'].includes(state.levelOfControl)) {
      throw new Error('Chrome policy or another extension controls your proxy. Resolve that in Chrome settings first.');
    }
    const pac = buildPac(endpoint.host, endpoint.port);
    await chrome.proxy.settings.set({
      value: { mode: 'pac_script', pacScript: { data: pac, mandatory: true } },
      scope: 'regular_only'
    });
    await chrome.storage.local.set({ endpoint, activePac: pac, connection: { status: 'untested' } });
    const result = await getState();
    if (!result.active) throw new Error('Chrome did not activate these proxy settings.');
    return result;
  }
  if (message.type === 'disable') {
    if (search?.running) {
      search.running = false;
      search.detail = 'Search stopped. Proxy off.';
      searchController.abort();
    }
    await chrome.proxy.settings.clear({ scope: 'regular_only' });
    await chrome.storage.local.remove(['activePac', 'connection']);
    return getState();
  }
  if (message.type === 'free-list') {
    const proxies = await fetchProxies();
    return { proxies };
  }
  throw new Error('Unknown request.');
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  handleMessage(message).then(
    result => sendResponse({ ok: true, ...result }),
    error => sendResponse({ ok: false, error: error.message })
  );
  return true;
});
chrome.proxy.settings.onChange.addListener(() => { getState().catch(() => {}); });
chrome.runtime.onStartup.addListener(() => { getState().catch(() => {}); });
chrome.runtime.onInstalled.addListener(() => { getState().catch(() => {}); });
