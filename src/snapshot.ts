import { activityRanges } from './analytics.ts';
import type { Snapshot } from './analytics.ts';
import { protocols } from './protocols.ts';

export async function loadSnapshot(signal: AbortSignal, transport = fetch): Promise<Snapshot | null> {
  const response = await transport(`${import.meta.env?.BASE_URL ?? '/'}snapshot.json`, { signal, cache: 'no-cache' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Snapshot request failed');
  const data = await response.json() as Snapshot | null;
  if (data === null) return null;
  if (data.version !== 1 || data.chainId !== 8453 || !data.results ||
    !Number.isFinite(Date.parse(data.collectedAt)) || !Number.isSafeInteger(data.observation?.end) ||
    !Number.isSafeInteger(data.coverage?.blocks) || !Array.isArray(data.evidence) ||
    typeof data.source?.name !== 'string' || !data.source.url?.startsWith('https://') ||
    !activityRanges.every(range => ['all', ...protocols.map(p => p.id)].every(id => {
      const metrics = data.results[range]?.[id as keyof Snapshot['results'][typeof range]];
      return Array.isArray(metrics?.daily) && metrics.daily.length === range &&
        metrics.daily.every(point => Number.isSafeInteger(point.day) &&
          Number.isSafeInteger(point.transactions) && point.transactions >= 0 &&
          Number.isSafeInteger(point.wallets) && point.wallets >= 0);
    }))) {
    throw new Error('Invalid snapshot');
  }
  return data;
}
