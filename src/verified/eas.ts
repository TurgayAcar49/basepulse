import { Attribution } from 'ox/erc8021';
import {
  concatHex, createPublicClient, createWalletClient, custom, encodeFunctionData, fallback, http,
  parseAbi, type Address, type EIP1193Provider, type Hex,
} from 'viem';
import { baseSepolia } from 'viem/chains';
import { BUILDER_CODE, EAS_ADDRESS, isDigest, parsePublisher, PUBLISHER_ADDRESS, publisherMessage, SEPOLIA_ID, type PublisherProof } from './report.ts';

export const SEPOLIA_RPC = 'https://base-sepolia-rpc.publicnode.com';
export const easAbi = parseAbi([
  'function timestamp(bytes32 data) returns (uint64)',
  'function getTimestamp(bytes32 data) view returns (uint64)',
]);
export const dataSuffix = Attribution.toDataSuffix({ codes: [BUILDER_CODE] });
const client = createPublicClient({
  chain: baseSepolia,
  ccipRead: false,
  transport: fallback([
    http(SEPOLIA_RPC, { timeout: 8_000, retryCount: 0 }),
    http('https://base-sepolia.gateway.tenderly.co', { timeout: 8_000, retryCount: 0 }),
  ], { retryCount: 0 }),
});

export const timestampData = (hash: Hex) => encodeFunctionData({
  abi: easAbi, functionName: 'timestamp', args: [hash],
});

export function readTimestamp(hash: Hex, blockTag: 'latest' | 'finalized') {
  return client.readContract({
    address: EAS_ADDRESS, abi: easAbi, functionName: 'getTimestamp', args: [hash], blockTag,
  });
}

export async function checkTimestamp(hash: Hex, read = readTimestamp) {
  const finalized = await read(hash, 'finalized');
  if (finalized > 0n) return { status: 'finalized' as const, timestamp: finalized };
  const latest = await read(hash, 'latest');
  return { status: latest > 0n ? 'pending' as const : 'missing' as const, timestamp: latest };
}

export function verifyPublisherSignature(proof: PublisherProof) {
  return client.verifyTypedData({
    ...publisherMessage(proof.reportHash), address: proof.publisher, signature: proof.signature,
  });
}

async function assertWallet(provider: EIP1193Provider, account: Address) {
  const chainId = await provider.request({ method: 'eth_chainId' });
  if (Number(chainId) !== SEPOLIA_ID) throw new Error('wrong-chain');
  const [active] = await provider.request({ method: 'eth_accounts' });
  if (parsePublisher(active) !== account) throw new Error('account-changed');
}

export async function estimateTimestampGas(account: Address, hash: Hex) {
  if (await readTimestamp(hash, 'latest') > 0n) throw new Error('already-timestamped');
  return client.estimateGas({
    account, to: EAS_ADDRESS, value: 0n, data: concatHex([timestampData(hash), dataSuffix]),
  });
}

export async function sendTimestamp(
  provider: EIP1193Provider, account: Address, hash: Hex,
  simulate: (account: Address, hash: Hex) => Promise<bigint> = estimateTimestampGas,
) {
  if (account !== PUBLISHER_ADDRESS || !isDigest(hash)) throw new Error('invalid-publisher');
  await assertWallet(provider, account);
  await simulate(account, hash);
  await assertWallet(provider, account);
  const wallet = createWalletClient({ account, chain: baseSepolia, transport: custom(provider, { retryCount: 0 }), dataSuffix });
  const transaction = await wallet.sendTransaction({ to: EAS_ADDRESS, data: timestampData(hash), value: 0n });
  if (!isDigest(transaction)) throw new Error('invalid-transaction-hash');
  return transaction;
}

export async function signPublisherProof(provider: EIP1193Provider, account: Address, hash: Hex): Promise<PublisherProof> {
  if (account !== PUBLISHER_ADDRESS || !isDigest(hash)) throw new Error('invalid-publisher');
  await assertWallet(provider, account);
  const wallet = createWalletClient({ account, chain: baseSepolia, transport: custom(provider, { retryCount: 0 }) });
  const signature = await wallet.signTypedData(publisherMessage(hash));
  return { version: 1, publisher: account, reportHash: hash, signature };
}

export async function checkDirectReceipt(hash: Hex, report: Hex) {
  const [transaction, receipt] = await Promise.all([
    client.getTransaction({ hash }), client.getTransactionReceipt({ hash }),
  ]);
  if (receipt.status !== 'success') return 'reverted';
  if (transaction.to?.toLowerCase() !== EAS_ADDRESS || transaction.value !== 0n ||
    !transaction.input.toLowerCase().startsWith(timestampData(report).toLowerCase())) return 'other-call';
  return Attribution.fromData(transaction.input)?.codes?.includes(BUILDER_CODE) ? 'attributed' : 'unattributed';
}
