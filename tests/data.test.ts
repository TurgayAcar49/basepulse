import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRpc } from '../scripts/rpc.ts';
import { loadSnapshot } from '../src/snapshot.ts';

const rpcEndpoint = 'https://example.test/rpc';
const noWait = async () => {};
const ok = (id: number, result: string) => ({ jsonrpc: '2.0', id, result });

test('retries throttled and transient responses, preserving RPC batch order', async () => {
  let attempts = 0;
  const delays: number[] = [];
  const rpc = createRpc(rpcEndpoint, async () => {
    attempts++;
    if (attempts === 1) return new Response(null, { status: 429, headers: { 'Retry-After': '2' } });
    if (attempts === 2) return new Response(null, { status: 503 });
    return Response.json([ok(1, 'second'), ok(0, 'first')]);
  }, async ms => { delays.push(ms); });
  assert.deepEqual(await rpc([['a', []], ['b', []]]), ['first', 'second']);
  assert.deepEqual(delays, [2000, 2000]);
});

test('rejects null, duplicate or failed RPC results and respects authorization errors', async () => {
  for (const bad of [[ok(0, 'x'), ok(0, 'y')], [ok(0, 'x')], [{ ...ok(0, 'x'), result: null }, ok(1, 'y')],
    [{ ...ok(0, 'x'), error: { code: -32602 } }, ok(1, 'y')]]) {
    const rpc = createRpc(rpcEndpoint, async () => Response.json(bad), noWait);
    await assert.rejects(rpc([['a', []], ['b', []]]), /RPC batch/);
  }
  const forbidden = createRpc(rpcEndpoint, async () => new Response(null, { status: 403 }), noWait);
  await assert.rejects(forbidden([['a', []]]), /403/);
});

test('treats a missing snapshot as unavailable and rejects service or schema errors', async () => {
  const { signal } = new AbortController();
  assert.equal(await loadSnapshot(signal, async () => new Response(null, { status: 404 })), null);
  assert.equal(await loadSnapshot(signal, async () => Response.json(null)), null);
  await assert.rejects(loadSnapshot(signal, async () => new Response(null, { status: 503 })), /request failed/);
  await assert.rejects(loadSnapshot(signal, async () => Response.json({ chainId: 1 })), /Invalid snapshot/);
});
