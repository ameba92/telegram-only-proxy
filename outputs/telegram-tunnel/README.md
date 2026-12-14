# Free Telegram tunnel

Uses the official Tor Expert Bundle for Windows x64, downloaded from:
https://dist.torproject.org/torbrowser/16.0.4/tor-expert-bundle-windows-x86_64-16.0.4.tar.gz

## Start

1. Extract the entire ZIP. Keep the tor folder and launcher together.
2. Right-click Start-Telegram-Tunnel.ps1 and select Run with PowerShell. If your execution policy blocks it, open PowerShell in this extracted folder and run: powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-Telegram-Tunnel.ps1
3. Wait until the window says Bootstrapped 100%. Keep it open.
4. Reload extension version 1.4 at chrome://extensions. Click Use Tor tunnel (19050), then reload Telegram Web.
5. Turn off the extension proxy before stopping the tunnel with Ctrl+C.

No administrator installation, VPN account, subscription, default-route change or system proxy change is needed. Tor listens only on 127.0.0.1:19050. The extension chooses which Telegram destinations use it. Tor can be slower than direct browsing; calls and destinations outside the extension scope are not covered. This setup does not provide Tor Browser's fingerprinting protections.

## Observed test on December 14, 2026

- Tor bootstrapped to 100% on this machine.
- check.torproject.org/api/ip reported IsTor: true.
- Telegram Web /a/ returned HTTP 200 in 2.76 seconds.
- kws2.web.telegram.org/apiws accepted the binary WebSocket handshake with HTTP 101.

These are live connection tests, not a Telegram account login or message-sync test. Availability can change.

The binary was retrieved using HTTPS from the official distribution server. Its detached OpenPGP signature has not been independently verified. Upstream license files remain with the bundled distribution.
