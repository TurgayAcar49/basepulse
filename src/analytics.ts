import type { ProtocolId } from './protocols.ts';

export const DAY_SECONDS = 86_400;
export const MIN_COHORT = 30;
export type Day = number;
export type Interaction = { hash: string; wallet: string; day: Day; protocol: ProtocolId };
export type Observation = { start: Day; cohortStart: Day; cohortEnd: Day; end: Day };

export function analyze(interactions: Interaction[], window: Observation, displayDays: number) {
  const activityStart = window.end - displayDays;
  const daily = Array.from({ length: displayDays }, (_, i) => ({
    day: activityStart + i, transactions: 0, wallets: 0,
  }));
  const dailyWallets = daily.map(() => new Set<string>());
  const walletDays = new Map<string, Set<Day>>();
  const walletTransactions = new Map<string, number>();
  const seen = new Set<string>();
  let transactions = 0;

  for (const row of interactions) {
    if (row.day < window.start || row.day >= window.end || seen.has(row.hash.toLowerCase())) continue;
    seen.add(row.hash.toLowerCase());
    const wallet = row.wallet.toLowerCase();
    const days = walletDays.get(wallet) ?? new Set<Day>();
    days.add(row.day);
    walletDays.set(wallet, days);
    if (row.day >= activityStart) {
      transactions++;
      walletTransactions.set(wallet, (walletTransactions.get(wallet) ?? 0) + 1);
      daily[row.day - activityStart].transactions++;
      dailyWallets[row.day - activityStart].add(wallet);
    }
  }

  let active = 0;
  let oneTime = 0;
  let singleDay = 0;
  let returning = 0;
  let cohort = 0;
  let returned7 = 0;
  let returned30 = 0;
  for (const [wallet, days] of walletDays) {
    const observed = [...days];
    const activeDays = observed.filter(day => day >= activityStart).length;
    if (activeDays > 0) active++;
    if (walletTransactions.get(wallet) === 1) oneTime++;
    else if (activeDays === 1) singleDay++;
    if (activeDays > 1) returning++;

    const first = Math.min(...observed);
    if (first >= window.cohortStart && first < window.cohortEnd && first + 30 < window.end) {
      cohort++;
      if (observed.some(day => day > first && day <= first + 7)) returned7++;
      if (observed.some(day => day > first && day <= first + 30)) returned30++;
    }
  }

  const returningRate = active ? returning / active : null;
  const retention7 = cohort >= MIN_COHORT ? returned7 / cohort : null;
  const retention30 = cohort >= MIN_COHORT ? returned30 / cohort : null;
  const score = returningRate === null || retention7 === null || retention30 === null
    ? null : 100 * (0.4 * returningRate + 0.2 * retention7 + 0.4 * retention30);

  return {
    transactions, active, returning, oneTime, singleDay, returningRate,
    retention7, retention30, cohort, returned7, returned30,
    average: active ? transactions / active : null, score,
    daily: daily.map((point, index) => ({ ...point, wallets: dailyWallets[index].size })),
  };
}

export const activityRanges = [7, 14, 30] as const;
export type ActivityRange = typeof activityRanges[number];
export type Metrics = ReturnType<typeof analyze>;

export type Snapshot = {
  version: 1;
  chainId: 8453;
  collectedAt: string;
  source: { name: string; url: string };
  observation: Observation;
  coverage: {
    blocks: number; slotsPerDay: number; secondsPerSlot: number;
    firstBlock: number; lastBlock: number; finalizedAtBlock: number;
  };
  contracts: { id: ProtocolId; contracts: readonly (readonly [string, string, string])[] }[];
  evidence: { protocol: ProtocolId; hash: string; block: number; day: Day }[];
  results: Record<ActivityRange, Record<ProtocolId | 'all', Metrics>>;
};
