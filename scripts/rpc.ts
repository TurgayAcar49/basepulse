type Call = readonly [method: string, params: unknown[]];
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export function createRpc(endpoint: string, transport = fetch, wait = pause) {
  return async function rpc<T>(calls: Call[]): Promise<T[]> {
    const body = JSON.stringify(calls.map(([method, params], id) => ({
      jsonrpc: '2.0', method, params, id,
    })));
    for (let attempt = 0; ; attempt++) {
      let response: Response | undefined;
      try {
        response = await transport(endpoint, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
          signal: AbortSignal.timeout(45_000),
        });
      } catch {
        if (attempt >= 3) throw new Error('RPC transport unavailable');
      }
      if (response?.ok) {
        const data: unknown = await response.json();
        if (Array.isArray(data) && data.some(entry => entry?.error?.code === -32005)) {
          if (attempt >= 3) throw new Error('RPC rate limit persisted across retries');
          await wait(1000 * 2 ** attempt);
          continue;
        }
        if (!Array.isArray(data) || data.length !== calls.length) throw new Error('Invalid RPC batch');
        const results = new Map<number, T>();
        for (const entry of data) {
          if (entry?.jsonrpc !== '2.0' || !Number.isInteger(entry.id) || entry.id < 0 ||
            entry.id >= calls.length || results.has(entry.id) || entry.error || entry.result == null) {
            throw new Error('RPC batch contains an invalid or missing result');
          }
          results.set(entry.id, entry.result);
        }
        return calls.map((_, id) => results.get(id)!);
      }
      if (response && (attempt >= 3 || (response.status !== 429 && response.status < 500))) {
        throw new Error(`RPC HTTP ${response.status}`);
      }
      const retry = response?.headers.get('Retry-After');
      const retryMs = !retry ? 0 : /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now();
      if (retryMs > 60_000) throw new Error('RPC is rate limited; retry after the provider cooldown');
      await wait(Math.max(retryMs || 0, 1000 * 2 ** attempt));
    }
  };
}
