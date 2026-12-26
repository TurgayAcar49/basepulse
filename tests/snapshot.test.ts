import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { activityRanges } from '../src/analytics.ts';
import type { ActivityRange, Snapshot } from '../src/analytics.ts';
import { loadSnapshot } from '../src/snapshot.ts';
import { protocols } from '../src/protocols.ts';

test('published snapshot reconciles samples, totals, trend series and cohort rates', async () => {
  const json = await readFile(new URL('../public/snapshot.json', import.meta.url), 'utf8');
  const { signal } = new AbortController();
  const snapshot = await loadSnapshot(signal, async () => new Response(json));
  assert.ok(snapshot);
  assert.equal(snapshot.observation.end - snapshot.observation.start, 75);
  assert.equal(snapshot.observation.cohortStart - snapshot.observation.start, 15);
  assert.equal(snapshot.observation.end - snapshot.observation.cohortEnd, 30);
  assert.ok(snapshot.coverage.lastBlock < snapshot.coverage.finalizedAtBlock);
  assert.deepEqual(snapshot.contracts, protocols.map(({ id, contracts }) => ({ id, contracts })));
  assert.equal(snapshot.coverage.slotsPerDay, 8);
  assert.equal(snapshot.coverage.secondsPerSlot, 4);
  for (const protocol of protocols) {
    assert.ok(snapshot.evidence.some(item => item.protocol === protocol.id && /^0x[0-9a-f]{64}$/i.test(item.hash)));
  }
  for (const range of activityRanges) {
    const metrics: Snapshot['results'][ActivityRange] = snapshot.results[range];
    const { all, ...individual } = metrics;
    assert.equal(all.transactions, Object.values(individual).reduce((sum, row) => sum + row.transactions, 0));
    for (const row of [all, ...Object.values(individual)]) {
      assert.equal(row.active, row.returning + row.oneTime + row.singleDay);
      assert.equal(row.transactions, row.daily.reduce((sum, day) => sum + day.transactions, 0));
      assert.equal(row.daily[0].day, snapshot.observation.end - range);
      assert.equal(row.daily.at(-1)?.day, snapshot.observation.end - 1);
      assert.ok(row.daily.every(day => day.wallets <= day.transactions));
      assert.ok(row.returned7 <= row.returned30 && row.returned30 <= row.cohort);
      assert.equal(row.returningRate, row.active ? row.returning / row.active : null);
      assert.equal(row.retention30, row.cohort >= 30 ? row.returned30 / row.cohort : null);
      if (row.score !== null) assert.ok(row.score >= 0 && row.score <= 100);
    }
  }
});
