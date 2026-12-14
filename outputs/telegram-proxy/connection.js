export async function probeTelegram(signal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) controller.abort();
  const timer = setTimeout(abort, 12000);
  const startedAt = Date.now();
  const page = async () => {
    const response = await fetch('https://web.telegram.org/a/?proxy_check=' + crypto.randomUUID(), {
      cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal
    });
    if (!response.ok) throw new Error('Telegram returned HTTP ' + response.status + '.');
    if (!/<title[^>]*>[^<]*Telegram/i.test(await response.text())) throw new Error('Unexpected Telegram page response.');
  };
  const socket = () => new Promise((resolve, reject) => {
    if (controller.signal.aborted) { reject(new Error('Connection check cancelled.')); return; }
    const ws = new WebSocket('wss://kws2.web.telegram.org/apiws', 'binary');
    let settled = false;
    const finish = error => {
      if (settled) return;
      settled = true;
      ws.onopen = ws.onclose = null;
      ws.onerror = () => {};
      controller.signal.removeEventListener('abort', onAbort);
      ws.close();
      if (error) reject(error); else resolve();
    };
    const onAbort = () => finish(new Error('No response within 12 seconds, or check cancelled.'));
    ws.onopen = () => finish();
    ws.onerror = ws.onclose = () => finish(new Error('Telegram WebSocket connection failed: the proxy or network could not complete the secure connection to kws2.web.telegram.org. Try another proxy.'));
    controller.signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    try {
      await page();
    } catch (error) {
      const failure = new Error('Telegram webpage check failed: ' + error.message);
      failure.name = error.name;
      failure.stage = 'page';
      throw failure;
    }
    try {
      await socket();
    } catch (error) {
      error.stage = 'websocket';
      throw error;
    }
    return { latencyMs: Date.now() - startedAt };
  } finally {
    clearTimeout(timer);
    controller.abort();
    signal?.removeEventListener('abort', abort);
  }
}
