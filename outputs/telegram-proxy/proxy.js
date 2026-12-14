export const FREE_LIST_URL = 'https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/socks5/data.txt';
export const FREE_LIST_URLS = [FREE_LIST_URL, 'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/socks5.txt'];
export const TELEGRAM_DOMAINS = ['telegram.org', 't.me', 'telegram.me'];

export function validateEndpoint(host, port) {
  const normalizedHost = String(host).trim().toLowerCase();
  const portText = String(port).trim();
  if (normalizedHost.length > 253 || !normalizedHost.split('.').every(label =>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
    throw new Error('Enter an IPv4 address or hostname without a scheme, credentials, or path.');
  }
  if (!/^[0-9]{1,5}$/.test(portText) || Number(portText) < 1 || Number(portText) > 65535) {
    throw new Error('Port must be a number between 1 and 65535.');
  }
  return { host: normalizedHost, port: Number(portText) };
}

export function buildPac(host, port) {
  const endpoint = validateEndpoint(host, port);
  return `function FindProxyForURL(url, host) {
    host = host.toLowerCase().replace(/\\.$/, "");
    var domains = ${JSON.stringify(TELEGRAM_DOMAINS)};
    for (var index = 0; index < domains.length; index++) {
      var domain = domains[index];
      if (host === domain || host.slice(-(domain.length + 1)) === "." + domain) {
        return "SOCKS5 ${endpoint.host}:${endpoint.port}";
      }
    }
    return "DIRECT";
  }`;
}

export function parseFreeList(text) {
  const unique = new Map();
  for (const line of text.split(/\r?\n/)) {
    const match = /^(?:socks5:\/\/)?([^:/\s]+):(\d+)\s*$/.exec(line.trim());
    if (!match) continue;
    try {
      const endpoint = validateEndpoint(match[1], match[2]);
      unique.set(`${endpoint.host}:${endpoint.port}`, endpoint);
    } catch {}
    if (unique.size >= 100) break;
  }
  return [...unique.values()];
}
