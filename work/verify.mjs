import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const root = new URL('../outputs/telegram-proxy/', import.meta.url);
const source = await fs.readFile(new URL('proxy.js', root), 'utf8');
const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
const { buildPac, validateEndpoint, parseFreeList, FREE_LIST_URL } = await import(moduleUrl);
const context = vm.createContext({});
vm.runInContext(buildPac('127.0.0.1', '1080'), context);
for (const host of ['telegram.org', 'web.telegram.org', 'web.telegram.org.', 'pluto.web.telegram.org', 't.me', 'telegram.me', 'WEB.TELEGRAM.ORG']) {
  assert.equal(context.FindProxyForURL('https://' + host, host), 'SOCKS5 127.0.0.1:1080');
}
for (const host of ['example.com', 'eviltelegram.org', 'telegram.org.evil.com', 'examplet.me', 'localhost']) {
  assert.equal(context.FindProxyForURL('https://' + host, host), 'DIRECT');
}
for (const host of ['', 'bad; DIRECT', 'user@host', 'https://host', 'host/path', '-bad.example']) {
  assert.throws(() => validateEndpoint(host, 1080));
}
for (const port of ['', 0, 65536, '1080; DIRECT', '1.5']) assert.throws(() => validateEndpoint('localhost', port));
assert.equal(parseFreeList('socks5://1.2.3.4:1080\nsocks5://1.2.3.4:1080\nhttp://x:80\nsocks5://bad:0').length, 1);
let stored = {};
let setting = { levelOfControl: 'controllable_by_this_extension', value: { mode: 'system' } };
let listener;
let badge;
const event = { addListener() {} };
globalThis.chrome = {
  proxy: { settings: {
    get: async () => structuredClone(setting),
    set: async ({ value, scope }) => { assert.equal(scope, 'regular_only'); setting = { value, levelOfControl: 'controlled_by_this_extension' }; },
    clear: async ({ scope }) => { assert.equal(scope, 'regular_only'); setting = { value: { mode: 'system' }, levelOfControl: 'controllable_by_this_extension' }; },
    onChange: event
  } },
  storage: { local: { get: async () => ({ ...stored }), set: async value => Object.assign(stored, value), remove: async keys => { for (const key of Array.isArray(keys) ? keys : [keys]) delete stored[key]; } } },
  action: { setBadgeText: async ({ text }) => { badge = text; }, setBadgeBackgroundColor: async () => {} },
  runtime: { id: 'test-extension', onMessage: { addListener(callback) { listener = callback; } }, onStartup: event, onInstalled: event }
};
const connectionUrl = 'data:text/javascript;base64,' + Buffer.from(await fs.readFile(new URL('connection.js', root), 'utf8')).toString('base64');
globalThis.WebSocket = class {
  constructor() { queueMicrotask(() => this.onopen?.()); }
  close() {}
};
const background = (await fs.readFile(new URL('background.js', root), 'utf8')).replace("'./proxy.js'", JSON.stringify(moduleUrl)).replace("'./connection.js'", JSON.stringify(connectionUrl));
await import('data:text/javascript;base64,' + Buffer.from(background).toString('base64'));
const send = message => new Promise(resolve => listener(message, { id: 'test-extension' }, resolve));
assert.equal((await send({ type: 'state' })).active, false);
assert.equal((await send({ type: 'enable', host: '127.0.0.1', port: 1080 })).active, true);
assert.equal(badge, '?');
assert.equal(setting.value.pacScript.mandatory, true);
const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  assert.ok(url.startsWith('https://web.telegram.org/a/?proxy_check='));
  assert.equal(options.credentials, 'omit');
  assert.equal(options.cache, 'no-store');
  return new Response('<html><title>Telegram Web</title></html>');
};
assert.equal((await send({ type: 'test' })).connection.status, 'passed');
assert.equal(badge, 'OK');
assert.equal((await send({ type: 'state' })).connection.status, 'passed');
globalThis.fetch = async () => { throw new DOMException('Timed out', 'TimeoutError'); };
const failed = await send({ type: 'test' });
assert.equal(failed.connection.status, 'failed');
assert.equal(failed.connection.stage, 'page');
assert.match(failed.connection.detail, /12 seconds/);
assert.equal(badge, 'FAIL');
globalThis.fetch = async () => new Response('unrelated page');
assert.equal((await send({ type: 'test' })).connection.status, 'failed');
globalThis.fetch = async () => new Response('Denied', { status: 403 });
assert.match((await send({ type: 'test' })).connection.detail, /403/);
const WorkingSocket = globalThis.WebSocket;
globalThis.WebSocket = class {
  constructor() { queueMicrotask(() => this.onerror?.()); }
  close() {}
};
globalThis.fetch = async () => new Response('<title>Telegram</title>');
const failedSocket = await send({ type: 'test' });
assert.match(failedSocket.connection.detail, /WebSocket/);
assert.equal(failedSocket.connection.stage, 'websocket');
globalThis.WebSocket = WorkingSocket;
let releaseFetch;
globalThis.fetch = () => new Promise(resolve => { releaseFetch = resolve; });
const pending = send({ type: 'test' });
while (!releaseFetch) await new Promise(resolve => setTimeout(resolve, 0));
assert.equal((await send({ type: 'state' })).connection.status, 'testing');
assert.equal((await send({ type: 'test' })).ok, false);
await send({ type: 'enable', host: 'localhost', port: 2080 });
releaseFetch(new Response('<title>Telegram</title>'));
await pending;
assert.equal((await send({ type: 'state' })).connection.status, 'untested');
globalThis.fetch = originalFetch;
assert.equal((await send({ type: 'disable' })).active, false);
assert.equal(badge, '');
assert.equal((await send({ type: 'test' })).ok, false);
assert.equal(stored.connection, undefined);
globalThis.fetch = async url => url.includes('raw.githubusercontent.com')
  ? new Response('socks5://8.8.8.8:1080\n127.0.0.1:1080\nsocks5://10.0.0.1:1080')
  : new Response('<title>Telegram</title>');
const found = await send({ type: 'find' });
assert.equal(found.connection.status, 'passed');
assert.equal(found.endpoint.host, '8.8.8.8');
assert.equal((await send({ type: 'state' })).search.running, false);
globalThis.fetch = async url => url.includes('raw.githubusercontent.com')
  ? new Response('8.8.4.4:1080')
  : new Response('Denied', { status: 403 });
await send({ type: 'find' });
assert.equal((await send({ type: 'state' })).endpoint.host, '8.8.8.8');
assert.equal((await send({ type: 'state' })).active, true);
await send({ type: 'disable' });
await send({ type: 'find' });
assert.equal((await send({ type: 'state' })).active, false);
let releaseLists = [];
globalThis.fetch = () => new Promise(resolve => releaseLists.push(resolve));
const cancelledSearch = send({ type: 'find' });
while (releaseLists.length < 2) await new Promise(resolve => setTimeout(resolve, 0));
await send({ type: 'disable' });
for (const resolve of releaseLists) resolve(new Response('8.8.8.8:1080'));
await cancelledSearch;
assert.equal((await send({ type: 'state' })).active, false);
globalThis.fetch = originalFetch;
setting.levelOfControl = 'controlled_by_other_extensions';
assert.equal((await send({ type: 'enable', host: '127.0.0.1', port: 1080 })).ok, false);
const manifest = JSON.parse(await fs.readFile(new URL('manifest.json', root), 'utf8'));
assert.equal(manifest.manifest_version, 3);
assert.deepEqual(manifest.permissions, ['proxy', 'storage']);
console.log('PASS: routing, lifecycle, page + WebSocket success/failure, errors, persistence, concurrency, auto search, private address filtering, previous proxy restoration, manifest.');
const response = await fetch(FREE_LIST_URL, { signal: AbortSignal.timeout(20000) });
assert.equal(response.ok, true);
assert.ok(parseFreeList(await response.text()).length > 0);
console.log('PASS: live free SOCKS5 list is reachable and parses successfully.');
