# Telegram Only Proxy 1.4.0

Chrome extension for routing Telegram domains through SOCKS5. The settings cover all regular Telegram tabs in the profile. Other websites connect directly, overriding any existing proxy while enabled.

1. Open chrome://extensions, enable Developer mode, and load the unpacked outputs/telegram-proxy folder.
2. For the optional Windows x64 tunnel, run outputs/telegram-tunnel/Start-Telegram-Tunnel.ps1 and wait for 100% bootstrap.
3. Choose **Use Tor tunnel (19050)** and reload Telegram Web. Turn the extension off before stopping the tunnel.

The connection test checks the webpage and one WebSocket handshake. Account access, calls and message delivery need separate verification. Public proxies can observe connection metadata.

See the [extension guide](outputs/telegram-proxy/README.md) and [tunnel guide](outputs/telegram-tunnel/README.md) for details and bundled Tor provenance. Run `node work/verify.mjs` with Node.js 22 or newer for mocked routing checks and a live proxy list check.
