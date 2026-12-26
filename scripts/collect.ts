import { rename, writeFile } from 'node:fs/promises';
import { loadEnvFile } from 'node:process';
import { analyze, activityRanges, DAY_SECONDS } from '../src/analytics.ts';
import type { Interaction, Snapshot } from '../src/analytics.ts';
import { protocols } from '../src/protocols.ts';
import { createRpc } from './rpc.ts';

try { loadEnvFile(); } catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

const publicRpc = 'https://base.gateway.tenderly.co';
const endpoint = process.env.BASE_RPC_URL || publicRpc;
const output = new URL('../public/snapshot.json', import.meta.url);
const temporary = new URL(`../public/snapshot.${process.pid}.tmp`, import.meta.url);
const sendRpc = createRpc(endpoint);
const routers = new Map(protocols.flatMap(protocol => protocol.contracts.map(
  ([, address]) => [address.toLowerCase(), protocol.id] as const,
)));
const hex = (value: number) => `0x${value.toString(16)}`;
const slotsPerDay = 8;
const secondsPerSlot = 4;
const observationDays = 75;
// First Denim block and its header timestamp, checked against the RPC on each run.
const denimBlock = 53_556_127;
const denimTimestamp = 1_793_901_601;

type Tx = { to: string | null; from: string; hash: string };
type Block = { number: string; timestamp: string; hash: string; transactions: Tx[] };
type Receipt = { status: string; transactionHash: string; blockHash: string };

let nextBatch = 0;
async function rpc<T>(calls: Parameters<typeof sendRpc>[0]): Promise<T[]> {
  const delay = nextBatch - Date.now();
  if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
  nextBatch = Date.now() + calls.length * 60;
  return sendRpc<T>(calls);
}

async function collect() {
  const [chain] = await rpc<string>([['eth_chainId', []]]);
  if (Number(chain) !== 8453) throw new Error('Expected Base Mainnet (chain 8453)');
  const [head] = await rpc<Block>([['eth_getBlockByNumber', ['finalized', false]]]);
  const [anchor] = await rpc<Block>([['eth_getBlockByNumber', [hex(denimBlock), false]]]);
  if (Number(anchor.number) !== denimBlock || Number(anchor.timestamp) !== denimTimestamp) {
    throw new Error('Unexpected Denim anchor');
  }
  const headTime = Number(head.timestamp);
  const headBlock = Number(head.number);
  const end = Math.floor(headTime / DAY_SECONDS);
  if (!Number.isSafeInteger(end) || !Number.isSafeInteger(headBlock)) throw new Error('Invalid finalized block');
  const observation = { start: end - observationDays, cohortStart: end - 60, cohortEnd: end - 30, end };
  const interactions: Interaction[] = [];
  const evidence: Snapshot['evidence'] = [];
  let firstBlock = 0;
  let lastBlock = 0;
  let blocks = 0;

  for (let day = observation.start; day < end; day++) {
    const offset = 300 + (day * 7919) % 10_000;
    for (let slot = 0; slot < slotsPerDay; slot++) {
      const startTime = day * DAY_SECONDS + slot * (DAY_SECONDS / slotsPerDay) + offset;
      const blockAt = (time: number) => denimBlock + (
        time >= denimTimestamp ? (time - denimTimestamp) * 5 : Math.ceil((time - denimTimestamp) / 2)
      );
      const first = blockAt(startTime);
      const until = blockAt(startTime + secondsPerSlot);
      if (until > headBlock) throw new Error('Sample extends beyond finality');
      const batch: Block[] = [];
      for (let start = first; start < until; start += 10) {
        batch.push(...await rpc<Block>(Array.from({ length: Math.min(10, until - start) }, (_, i) =>
          ['eth_getBlockByNumber', [hex(start + i), true]])));
      }
      const candidates = batch.flatMap((block, i) => {
        const timestamp = Number(block.timestamp);
        if (Number(block.number) !== first + i || !Number.isSafeInteger(timestamp) ||
          timestamp < startTime || timestamp >= startTime + secondsPerSlot ||
          !Array.isArray(block.transactions) || typeof block.hash !== 'string') {
          throw new Error('Missing block or unexpected Base block cadence');
        }
        return block.transactions.flatMap(tx => {
          if (!tx || typeof tx.hash !== 'string' || typeof tx.from !== 'string' ||
            (tx.to !== null && typeof tx.to !== 'string')) throw new Error('Expected full block transactions');
          const protocol = tx.to && routers.get(tx.to.toLowerCase());
          return protocol ? [{ tx, protocol, block }] : [];
        });
      });
      for (let offset = 0; offset < candidates.length; offset += 10) {
        const page = candidates.slice(offset, offset + 10);
        const receipts = await rpc<Receipt>(page.map(({ tx }) => ['eth_getTransactionReceipt', [tx.hash]]));
        receipts.forEach((receipt, i) => {
          const { tx, protocol, block } = page[i];
          if (receipt.blockHash !== block.hash || receipt.transactionHash !== tx.hash ||
            !['0x0', '0x1'].includes(receipt.status)) throw new Error('Inconsistent transaction receipt');
          if (receipt.status === '0x1') {
            interactions.push({ hash: tx.hash, wallet: tx.from, day, protocol });
            if (evidence.filter(item => item.protocol === protocol).length < 3) {
              evidence.push({ protocol, hash: tx.hash, block: Number(block.number), day });
            }
          }
        });
      }
      firstBlock ||= first;
      lastBlock = until - 1;
      blocks += batch.length;
    }
    if ((day + 1 - observation.start) % 5 === 0) {
      console.log(`Observed ${day + 1 - observation.start}/${observationDays} complete UTC days, ${interactions.length} successful router calls.`);
    }
  }

  const results = Object.fromEntries(activityRanges.map(range => [range, {
    all: analyze(interactions, observation, range),
    ...Object.fromEntries(protocols.map(({ id }) => [
      id, analyze(interactions.filter(item => item.protocol === id), observation, range),
    ])),
  }])) as Snapshot['results'];
  const snapshot: Snapshot = {
    version: 1, chainId: 8453, collectedAt: new Date().toISOString(),
    source: endpoint === publicRpc
      ? { name: 'Tenderly · Base RPC', url: 'https://docs.tenderly.co/node-rpc/overview#public-endpoint-limits' }
      : { name: 'Configured Base RPC', url: 'https://docs.base.org/get-started/connect-to-base' },
    observation,
    coverage: { blocks, slotsPerDay, secondsPerSlot, firstBlock, lastBlock, finalizedAtBlock: headBlock },
    contracts: protocols.map(({ id, contracts }) => ({ id, contracts })),
    evidence, results,
  };

  const payload = JSON.stringify(snapshot, null, 2) + '\n';
  await writeFile(temporary, payload, { flag: 'wx' });
  await rename(temporary, output);
  console.log(`Published ${blocks} sampled finalized blocks and ${interactions.length} successful router calls.`);
}

collect().catch(error => {
  console.error(`Collection failed. Existing snapshot preserved. ${error instanceof Error ? error.message : 'Unknown error'}`);
  process.exitCode = 1;
});
