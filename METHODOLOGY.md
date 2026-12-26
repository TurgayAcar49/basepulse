# BasePulse methodology

## Source selection

| Source | Role in the MVP |
| --- | --- |
| [Tenderly Base Mainnet RPC](https://docs.tenderly.co/node-rpc/overview#public-endpoint-limits) | Primary source for finalized block bodies and receipts, including blocks from before the Denim upgrade. |
| [Base official RPC](https://docs.base.org/get-started/connect-to-base) | Public and best effort. Requests from the collection environment returned HTTP 403. |
| [PublicNode Base RPC](https://base.publicnode.com/) | Verified recent block reads. Older blocks in the intended window required a personal token. |
| [BaseScan / Etherscan API v2](https://docs.etherscan.io/supported-chains) | BaseScan links support public verification. The account API was not used for collection. |
| [Blockscout](https://docs.blockscout.com/devs/apis) | The tested Base endpoints returned HTTP 403. |
| [Dune SQL API](https://dune.com/docs/api-reference/executions/endpoint/execute-sql) | Can support a fuller future index. Query execution requires an API key and may consume credits. |

The contract allowlist is in [protocols.ts](src/protocols.ts). It includes Aerodrome Classic and Slipstream routers, selected Uniswap routers and PancakeSwap v3 and Infinity routers. Each record has its official deployment reference. The dashboard links the address to BaseScan and shows example successful transaction hashes from each protocol when available.

## Observations

Collection ends at midnight UTC at the beginning of the finalized head's calendar day. The snapshot covers the 75 complete days preceding that boundary. For UTC Unix day number `d`, each of eight three-hour slots begins sampling at `300 + ((d × 7919) mod 10000)` seconds from the slot's start. Each interval is four seconds long and end-exclusive. The same intervals apply to all protocols. This deterministic design covers 32 seconds per day and has no weighting or extrapolation.

Block resolution uses Base's two-second cadence before Denim and its 200 ms cadence beginning at canonical block 53,556,127, at 18:00:01 UTC on November 5, 2026. The collector verifies the anchor and checks each returned block against its intended time interval. [Base Denim migration documentation](https://docs.base.org/upgrades/denim/migrate-from-flashblocks).

A counted interaction is a distinct transaction hash with a listed router as its top-level `to` address and a receipt status of `0x1`. An address is the top-level `from` field. Comparisons group by destination protocol. The overall series and overview use the union of the tracked protocols, deduplicating senders across them. Router calls may include operations other than swaps.

## Activity metrics

The selected 7-, 14-, or 30-day activity period always ends at the snapshot boundary.

| Metric | Rule |
| --- | --- |
| Total Transactions | Count distinct successful transaction hashes in the selected period. |
| Unique Active Wallets | Count distinct sender addresses with at least one transaction. |
| Returning Wallets | Count wallets with transactions on at least two distinct UTC dates. |
| Returning Wallet Rate | Returning wallets divided by active wallets. |
| One-time Wallets | Count wallets with exactly one observed transaction. |
| Same-day Repeat Wallets | Count wallets with multiple transactions, all on the same UTC date. |
| Average Transactions per Active Wallet | Total transactions divided by active wallets. |

Daily wallets are deduplicated independently per UTC date. Adding daily wallet counts therefore counts a repeat wallet more than once. When a denominator is zero the corresponding rate or average is N/A.

## Cohort metrics

Use all observed transactions for each protocol to identify the first observed UTC day for each sender. The cohort consists of addresses whose first observation falls in days 16–45 of the 75-day window. Days 1–15 supply lookback and days 46–75 allow every eligible wallet at least 30 days of follow-up. Overall metrics find first observations across the union of protocols.

7-Day Retention is the share of eligible wallets observed again within days 1–7 after first observation. 30-Day Retention uses days 1–30. Both bounds include the final day and exclude day 0. Both rates share the same denominator. Rates are N/A below 30 eligible wallets. Activity-period selection leaves the cohort dates fixed.

## Organic Retention Score

```text
Score = 100 × (0.40 × returning wallet rate + 0.20 × 7-day retention + 0.40 × 30-day retention)
```

All inputs are proportions. The score spans 0–100, is displayed to one decimal, and is N/A if an input is unavailable. The weights deliberately give returning wallet rate and longer-horizon retention the largest shares. This is an experimental indicator of observed recurrence, and the ranking is sensitive to router selection, protocol traffic mix, time range, and sample size. The score does not establish which activity was driven by incentives. Addresses can belong to bots or intermediaries, represent several people, or belong to someone with multiple addresses. Observed first appearances and returns can differ from a wallet's full history.
