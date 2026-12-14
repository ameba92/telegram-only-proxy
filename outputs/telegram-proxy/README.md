# Telegram Only Proxy

A Chrome Manifest V3 extension that routes `telegram.org`, `t.me`, `telegram.me`, and their subdomains through a SOCKS5 proxy. Other destinations connect directly. Applies to all regular tabs in this Chrome profile, including Telegram requests initiated from other sites.

## Install

1. Extract the ZIP if using the packaged download.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked** and choose the `telegram-proxy` folder containing `manifest.json`.
5. Pin **Telegram Only Proxy** from Chrome's Extensions menu.

## Connect

### Automatic selection (version 1.2)

Click **Find working proxy**. The extension fetches and combines Proxifly and TheSpeedX public SOCKS5 lists, filters private addresses, and tries a random sample of up to 12 servers. Each candidate must load the Telegram Web page and open a TLS WebSocket to Telegram's DC2 endpoint within 12 seconds. The first candidate to pass remains enabled. Progress appears in the popup; you can close and reopen it during the search. Click **Stop search and turn off** to cancel. A failed search restores the previous active proxy, or turns off if none was active. Telegram connections may be interrupted during testing. No free server is guaranteed to pass.

The check verifies a WebSocket handshake, not an authenticated Telegram message exchange. Other data centers, account sync, calls and media may still fail. The badge records the last test, not continuous monitoring. Chrome 110 or newer is required; interrupted browser sessions do not resume searches.

1. Open the extension and click **Fetch free SOCKS5 list**, then choose a server. Alternatively, enter your own SOCKS5 hostname and port. Username/password authentication and IPv6 proxy addresses are not supported. Telegram MTProto proxy links cannot be used here.
2. Click **Enable for Telegram**.
3. Open or reload https://web.telegram.org/. Close and reopen Telegram tabs if an existing connection persists.
4. Enabling automatically checks the public Telegram Web page and a Telegram WebSocket through the configured route, with a 12-second timeout. The popup shows testing, last check passed (with duration and time), or failed. The toolbar badge shows …, OK, or FAIL; ? means untested. Click **Test connection** to check again. The result persists if the popup closes.
   A passed check confirms the page and WebSocket responded at that time; it does not confirm message synchronization, other data centers, media, or calls. Page checks omit account cookies and disable caching. Try another server if Telegram cannot sync.
5. Click **Turn off** to remove this extension's proxy settings and let Chrome resume its underlying configuration.

## Scope and limitations

### Connection errors in Chrome

Chrome may record failed test connections in the extension's Errors page even when the extension handles them. ERR_PROXY_CONNECTION_FAILED means Chrome could not establish the proxy connection. ERR_CONNECTION_RESET means the connection was reset; the message alone cannot identify whether the proxy, destination, or intervening network caused it. These do not establish a JavaScript crash. Version 1.3.1 checks the webpage before opening a WebSocket, reports which stage failed, and retains the most recent failed candidate in search progress. Failed network attempts can still appear in Chrome's log. Clearing that log does not repair a proxy. Try Find working proxy again or provide a reachable SOCKS5 server.

- This is a website proxy, not a device VPN. Chrome does not offer per-tab proxy settings. Incognito and other Chrome profiles are excluded.
- Telegram destinations have no `DIRECT` fallback in the generated PAC script. This is not a full traffic kill switch: existing connections, WebRTC calls, DNS, other applications, and destinations outside the listed domains are not covered.
- While active, this configuration overrides your regular Chrome proxy settings: non-Telegram destinations use `DIRECT`, even if you previously used a different proxy. Managed Chrome settings or another extension may prevent activation.
- Public proxy availability and privacy are not guaranteed. The free list is fetched only when requested, from Proxifly's public GitHub repository, with no API key or payment. It is not an official VPN service, and listed servers are not tested or endorsed.
- A proxy operator can observe connection metadata; HTTPS protects Telegram content in transit. Do not bypass browser certificate warnings.
- The extension stores its proxy endpoint, PAC configuration, and most recent connection check locally. Checks fetch the public Telegram Web HTML page and inspect its title. It does not read your open tabs, messages, cookies, or account credentials. No analytics are included.

## Sources

- Chrome proxy API: https://developer.chrome.com/docs/extensions/reference/api/proxy
- Free list: https://github.com/proxifly/free-proxy-list
- Additional free list: https://github.com/TheSpeedX/PROXY-List
- Telegram Web transport source: https://github.com/morethanwords/tweb/blob/master/src/lib/mtproto/dcConfigurator.ts

## Validation

Routing logic, input validation, list parsing, and mocked Chrome settings lifecycle were checked using Node.js. A live Chrome installation and working proxy connection still require manual verification.
