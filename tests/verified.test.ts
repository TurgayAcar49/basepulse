import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Attribution } from 'ox/erc8021';
import { concatHex, recoverTypedDataAddress, type EIP1193Provider, type Hex } from 'viem';
import { checkTimestamp, dataSuffix, sendTimestamp, signPublisherProof, timestampData } from '../src/verified/eas.ts';
import { discoverWallets, type DiscoveredWallet } from '../src/verified/providers.ts';
import { BUILDER_CODE, EAS_ADDRESS, hashReport, isDigest, parseProof, PUBLISHER_ADDRESS, publisherMessage, verifyPublisher } from '../src/verified/report.ts';

const pilotHash = '0xac5bf94ca35e4864077e773642992ef07a76cc2497d83ac4ee88691f73a035eb';
const otherHash = `0x${'11'.repeat(32)}` as Hex;
const otherAccount = '0x0000000000000000000000000000000000000001';
const proof = {
  version: 1, publisher: PUBLISHER_ADDRESS, reportHash: pilotHash, signature: '0x1122',
} as const;

test('hashes the exact frozen pilot report and detects a changed byte', async () => {
  const report = await readFile(new URL('../public/verified/initial-report.json', import.meta.url));
  assert.equal(await hashReport(Uint8Array.from(report).buffer), pilotHash);
  const text = new TextEncoder().encode(report.toString('utf8') + ' ');
  assert.notEqual(await hashReport(text.buffer), pilotHash);
  await assert.rejects(hashReport(new ArrayBuffer(0)), /size/);
});

test('the published EIP-712 proof binds the real pilot bytes to the designated publisher', async () => {
  const report = await readFile(new URL('../public/verified/initial-report.json', import.meta.url));
  const release = JSON.parse(await readFile(new URL('../public/verified/release.json', import.meta.url), 'utf8'));
  const releasedProof = parseProof(JSON.stringify(release.proof));
  const hash = await hashReport(Uint8Array.from(report).buffer);
  assert.ok(isDigest(release.transactionHash));
  assert.equal(releasedProof.reportHash, hash);
  assert.equal(releasedProof.publisher, PUBLISHER_ADDRESS);
  assert.equal(await recoverTypedDataAddress({
    ...publisherMessage(hash), signature: releasedProof.signature,
  }), PUBLISHER_ADDRESS);
  assert.notEqual(await recoverTypedDataAddress({
    ...publisherMessage(otherHash), signature: releasedProof.signature,
  }), PUBLISHER_ADDRESS);
});

test('distinguishes finalized, pending and absent timestamps and propagates RPC failure', async () => {
  assert.deepEqual(await checkTimestamp(pilotHash, async () => 123n), { status: 'finalized', timestamp: 123n });
  assert.deepEqual(await checkTimestamp(pilotHash, async (_, tag) => tag === 'latest' ? 123n : 0n),
    { status: 'pending', timestamp: 123n });
  assert.deepEqual(await checkTimestamp(pilotHash, async () => 0n), { status: 'missing', timestamp: 0n });
  await assert.rejects(checkTimestamp(pilotHash, async () => { throw new Error('offline'); }), /offline/);
});

test('publisher verification requires both the exact report and the trusted publisher', async () => {
  const parsed = parseProof(JSON.stringify(proof));
  assert.equal(await verifyPublisher(pilotHash, undefined, PUBLISHER_ADDRESS, async () => true), 'no-proof');
  assert.equal(await verifyPublisher(otherHash, parsed, PUBLISHER_ADDRESS, async () => true), 'report-mismatch');
  assert.equal(await verifyPublisher(pilotHash, parsed, otherAccount, async () => true), 'publisher-mismatch');
  assert.equal(await verifyPublisher(pilotHash, parsed, PUBLISHER_ADDRESS, async () => false), 'invalid-signature');
  assert.equal(await verifyPublisher(pilotHash, parsed, PUBLISHER_ADDRESS, async () => true), 'valid');
  assert.throws(() => parseProof(JSON.stringify({ ...proof, signature: '0x001' })), /Invalid publisher proof/);
  assert.throws(() => parseProof(JSON.stringify({ ...proof, version: 2 })), /Invalid publisher proof/);
});

function wallet(chainId = '0x14a34') {
  const writes: unknown[] = [];
  const signatures: unknown[] = [];
  let account: string = PUBLISHER_ADDRESS;
  const provider = {
    request: async ({ method, params }: { method: string; params: unknown }) => {
      if (method === 'eth_chainId') return chainId;
      if (method === 'eth_accounts') return [account];
      if (method === 'eth_sendTransaction') { writes.push(params); return otherHash; }
      if (method === 'eth_signTypedData_v4') { signatures.push(params); return proof.signature; }
      throw new Error(`Unexpected wallet method ${method}`);
    },
  } as unknown as EIP1193Provider;
  return { provider, writes, signatures, changeAccount: () => { account = otherAccount; } };
}

test('passes a zero-value Base Sepolia EAS call to the wallet with the official ERC-8021 suffix', async () => {
  const { provider, writes } = wallet();
  const sent = await sendTimestamp(provider, PUBLISHER_ADDRESS, pilotHash, async (account, hash) => {
    assert.equal(account, PUBLISHER_ADDRESS);
    assert.equal(hash, pilotHash);
    return 51_000n;
  });
  assert.equal(sent, otherHash);
  assert.equal(writes.length, 1);
  const [request] = writes[0] as [Record<string, Hex>];
  assert.equal(request.to, EAS_ADDRESS);
  assert.equal(BigInt(request.value), 0n);
  assert.equal(request.data, concatHex([timestampData(pilotHash), dataSuffix]));
  assert.deepEqual(Attribution.fromData(request.data)?.codes, [BUILDER_CODE]);
});

test('never prompts for a send on Mainnet, after an account change or after failed simulation', async () => {
  const mainnet = wallet('0x2105');
  await assert.rejects(sendTimestamp(mainnet.provider, PUBLISHER_ADDRESS, pilotHash, async () => 0n), /wrong-chain/);
  assert.equal(mainnet.writes.length, 0);
  const switched = wallet();
  await assert.rejects(sendTimestamp(switched.provider, PUBLISHER_ADDRESS, pilotHash, async () => {
    switched.changeAccount();
    return 51_000n;
  }), /account-changed/);
  assert.equal(switched.writes.length, 0);
  const failed = wallet();
  await assert.rejects(sendTimestamp(failed.provider, PUBLISHER_ADDRESS, pilotHash, async () => {
    throw new Error('already-timestamped');
  }), /already-timestamped/);
  assert.equal(failed.writes.length, 0);
});

test('publisher proof requests an EIP-712 signature only from the pinned publisher on Sepolia', async () => {
  const { provider, writes, signatures } = wallet();
  await assert.rejects(signPublisherProof(provider, otherAccount, pilotHash), /invalid-publisher/);
  assert.deepEqual(await signPublisherProof(provider, PUBLISHER_ADDRESS, pilotHash), proof);
  assert.equal(writes.length, 0);
  const [sender, payload] = signatures[0] as [string, string];
  assert.equal(sender.toLowerCase(), PUBLISHER_ADDRESS.toLowerCase());
  const typedData = JSON.parse(payload);
  assert.equal(Number(typedData.domain.chainId), 84532);
  assert.equal(typedData.domain.verifyingContract, EAS_ADDRESS);
  assert.equal(typedData.message.reportHash, pilotHash);
});

test('discovers four separate EIP-6963 providers without requesting any accounts', () => {
  const target = new EventTarget();
  const discovered: DiscoveredWallet[][] = [];
  const ids = ['io.metamask', 'io.rabby', 'com.okex.wallet', 'com.coinbase.wallet'];
  target.addEventListener('eip6963:requestProvider', () => {
    for (const rdns of ids) {
      const mock = { request: () => { throw new Error('Discovery must not contact the wallet'); } };
      target.dispatchEvent(new CustomEvent('eip6963:announceProvider', {
        detail: { provider: mock, info: { uuid: rdns, rdns, name: rdns } },
      }));
    }
  });
  const cleanup = discoverWallets(target as Window, wallets => discovered.push(wallets));
  assert.deepEqual(discovered.at(-1)?.map(item => item.name), ['MetaMask', 'Rabby', 'OKX Wallet', 'Coinbase Wallet']);
  cleanup();
  target.dispatchEvent(new Event('eip6963:requestProvider'));
  assert.equal(discovered.length, 4);
});
