import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze, MIN_COHORT } from '../src/analytics.ts';
import type { Interaction } from '../src/analytics.ts';

const window = { start: 0, cohortStart: 15, cohortEnd: 45, end: 75 };

function row(wallet: string, day: number, hash = `${wallet}-${day}`): Interaction {
  return { wallet, day, hash, protocol: 'aerodrome' };
}

test('deduplicates success rows and buckets wallets by UTC days', () => {
  const data = [
    row('ALICE', 74), row('alice', 73), row('ALICE', 74, 'alice-74'),
    row('bob', 72), row('bob', 72, 'second-bob'),
    row('charlie', 70), row('charlie', 75),
    { ...row('ALICE', 74, 'other-router'), protocol: 'uniswap' as const },
  ];
  const result = analyze(data, window, 7);
  assert.equal(result.transactions, 6);
  assert.equal(result.active, 3);
  assert.equal(result.oneTime, 1);
  assert.equal(result.singleDay, 1);
  assert.equal(result.returning, 1);
  assert.equal(result.returningRate, 1 / 3);
  assert.equal(result.average, 2);
  assert.deepEqual(result.daily.at(-1), { day: 74, transactions: 2, wallets: 1 });
  assert.equal(result.daily.reduce((sum, day) => sum + day.transactions, 0), result.transactions);
});

test('retention uses the same mature cohort and inclusive UTC horizons', () => {
  const cohort = Array.from({ length: MIN_COHORT }, (_, i) => row(`w${i}`, 44));
  const result = analyze([
    ...cohort, row('w0', 51), row('w1', 74), row('w2', 52),
    row('w3', 44, 'same-day'), row('w4', 75),
    row('lookback', 14), row('lookback', 15), row('too-recent', 45),
  ], window, 30);
  assert.equal(result.cohort, MIN_COHORT);
  assert.equal(result.returned7, 1);
  assert.equal(result.returned30, 3);
  assert.equal(result.retention7, 1 / MIN_COHORT);
  assert.equal(result.retention30, 3 / MIN_COHORT);
  assert.ok(Math.abs(result.score! - 100 * (0.2 / MIN_COHORT + 0.4 * 3 / MIN_COHORT)) < 1e-10);
  const short = analyze(cohort, { ...window, end: 74 }, 7);
  assert.equal(short.cohort, 0);
  assert.equal(short.retention30, null);
});

test('score reaches 100 when all measured rates are 100%', () => {
  const data = Array.from({ length: MIN_COHORT }, (_, i) => [row(`w${i}`, 44), row(`w${i}`, 45), row(`w${i}`, 46)]).flat();
  assert.equal(analyze(data, window, 30).score, 100);
});

test('reports no ratios for empty activity and suppresses undersized cohorts', () => {
  const result = analyze([], window, 7);
  assert.equal(result.returningRate, null);
  assert.equal(result.score, null);
  assert.equal(result.average, null);
  assert.ok(result.daily.every(day => day.wallets === 0 && day.transactions === 0));
  const small = analyze([row('small', 43), row('small', 45)], window, 30);
  assert.equal(small.cohort, 1);
  assert.equal(small.returned7, 1);
  assert.equal(small.retention7, null);
  assert.equal(small.retention30, null);
  assert.equal(small.score, null);
});
