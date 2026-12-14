const element = id => document.getElementById(id);

async function request(message) {
  const result = await chrome.runtime.sendMessage(message);
  if (!result?.ok) throw new Error(result?.error || 'Extension did not respond. Reopen the popup.');
  return result;
}

function render(state) {
  const status = state.connection?.status;
  const searching = Boolean(state.search?.running);
  element('local').disabled = searching || status === 'testing';
  element('tor').disabled = searching || status === 'testing';
  element('find').disabled = searching || status === 'testing';
  element('search').textContent = state.search?.detail || 'Tests up to 12 servers. Telegram routing changes during testing. Turn off to stop.';
  if (searching && state.search?.lastFailure) element('search').textContent += ' Previous attempt: ' + state.search.lastFailure;
  element('status').textContent = !state.active ? 'Telegram proxy off' : status === 'passed' ? 'Telegram reachable — last check passed' : status === 'failed' ? 'Connection check failed' : status === 'testing' ? 'Testing Telegram…' : 'Proxy enabled — not tested';
  element('indicator').classList.toggle('active', state.active && status === 'passed');
  element('indicator').classList.toggle('testing', state.active && status === 'testing');
  element('indicator').classList.toggle('failed', state.active && status === 'failed');
  element('test').disabled = !state.active || status === 'testing' || searching;
  element('enable').disabled = status === 'testing' || searching;
  element('disable').disabled = !state.controlled && !searching;
  element('disable').textContent = searching ? 'Stop search and turn off' : 'Turn off';
  element('connection').textContent = !state.active ? 'Enable a proxy to check Telegram connectivity.' : status === 'testing' ? 'Checking Telegram page and WebSocket. Allow up to 12 seconds per proxy.' : state.connection?.detail || 'Proxy settings applied. Run a connection check.';
  if (state.active && state.connection?.checkedAt) {
    element('connection').textContent += ' Checked ' + new Date(state.connection.checkedAt).toLocaleTimeString() + (status === 'passed' ? ' · ' + (state.connection.latencyMs / 1000).toFixed(1) + 's' : '');
  }
}

async function checkConnection() {
  element('status').textContent = 'Testing Telegram…';
  element('connection').textContent = 'Checking Telegram page and WebSocket. Allow up to 12 seconds…';
  element('indicator').className = 'testing';
  element('test').disabled = true;
  element('enable').disabled = true;
  render(await request({ type: 'test' }));
}

async function perform(button, action) {
  button.disabled = true;
  element('message').textContent = '';
  try { await action(); } catch (error) { element('message').textContent = error.message; }
  finally {
    button.disabled = false;
    try { render(await request({ type: 'state' })); } catch {}
  }
}

element('settings').addEventListener('submit', event => {
  event.preventDefault();
  perform(element('enable'), async () => {
    render(await request({ type: 'enable', host: element('host').value, port: element('port').value }));
    await checkConnection();
  });
});
element('test').addEventListener('click', () => perform(element('test'), checkConnection));
element('tor').addEventListener('click', () => perform(element('tor'), async () => {
  element('host').value = '127.0.0.1';
  element('port').value = '19050';
  render(await request({ type: 'enable', host: '127.0.0.1', port: 19050 }));
  await checkConnection();
  element('message').textContent = 'Keep the Tor tunnel running. If testing fails, wait for Bootstrapped 100% in the tunnel window and test again.';
}));
element('local').addEventListener('click', () => perform(element('local'), async () => {
  element('host').value = '127.0.0.1';
  element('port').value = '1080';
  const previous = await request({ type: 'state' });
  render(await request({ type: 'enable', host: '127.0.0.1', port: 1080 }));
  await checkConnection();
  const checked = await request({ type: 'state' });
  if (checked.connection?.status !== 'passed') {
    if (previous.active && previous.endpoint) {
      render(await request({ type: 'enable', ...previous.endpoint }));
      element('host').value = previous.endpoint.host;
      element('port').value = previous.endpoint.port;
    } else {
      render(await request({ type: 'disable' }));
    }
    element('message').textContent = 'Local VPN proxy did not pass. Start a VPN-backed SOCKS5 server on port 1080 first. Previous routing restored.';
  }
}));
element('find').addEventListener('click', () => perform(element('find'), async () => {
  element('search').textContent = 'Fetching proxies…';
  const state = await request({ type: 'find' });
  render(state);
  if (state.endpoint) {
    element('host').value = state.endpoint.host;
    element('port').value = state.endpoint.port;
  }
}));
element('disable').addEventListener('click', () => perform(element('disable'), async () => {
  render(await request({ type: 'disable' }));
  element('message').textContent = 'Proxy off. Reload Telegram.';
}));
element('fetch').addEventListener('click', () => perform(element('fetch'), async () => {
  const { proxies } = await request({ type: 'free-list' });
  element('proxies').replaceChildren(new Option('Choose a public proxy…', ''));
  for (const endpoint of proxies) {
    const address = `${endpoint.host}:${endpoint.port}`;
    element('proxies').add(new Option(address, address));
  }
  element('proxy-label').hidden = false;
  element('proxies').hidden = false;
  element('message').textContent = 'Loaded ' + proxies.length + ' untested servers from two public lists. Select one, then enable.';
}));
element('proxies').addEventListener('change', () => {
  if (!element('proxies').value) return;
  const [host, port] = element('proxies').value.split(':');
  element('host').value = host;
  element('port').value = port;
});

try {
  const state = await request({ type: 'state' });
  render(state);
  if (state.endpoint) {
    element('host').value = state.endpoint.host;
    element('port').value = state.endpoint.port;
  }
} catch (error) {
  element('status').textContent = 'Settings unavailable';
  element('message').textContent = error.message;
}

setInterval(async () => {
  try { render(await request({ type: 'state' })); } catch {}
}, 1000);
