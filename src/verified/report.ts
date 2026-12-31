import { getAddress, isAddress, type Address, type Hex } from 'viem';

export const REPORT_PATH = 'verified/initial-report.json';
export const MAX_REPORT_BYTES = 2 * 1024 * 1024;
export const MAX_PROOF_BYTES = 16 * 1024;
export const SEPOLIA_ID = 84532;
export const EAS_ADDRESS = '0x4200000000000000000000000000000000000021';
export const BUILDER_CODE = 'bc_yr4tdrip';
export const PUBLISHER_ADDRESS = '0x68351DBAa918eb713b8CBbe99FF720b6Ca7f21bf';

export function isDigest(value: unknown): value is Hex {
  return typeof value === 'string' && /^0x[\da-f]{64}$/i.test(value);
}

export function parsePublisher(value: unknown): Address | undefined {
  return typeof value === 'string' && isAddress(value.trim()) ? getAddress(value.trim()) : undefined;
}

export async function hashReport(data: ArrayBuffer): Promise<Hex> {
  if (!data.byteLength || data.byteLength > MAX_REPORT_BYTES) throw new Error('Invalid report size');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return `0x${Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

export function publisherMessage(reportHash: Hex) {
  return {
    domain: {
      name: 'BasePulse Verified Analytics',
      version: '1',
      chainId: SEPOLIA_ID,
      verifyingContract: EAS_ADDRESS,
    },
    primaryType: 'Report',
    types: { Report: [{ name: 'reportHash', type: 'bytes32' }] },
    message: { reportHash },
  } as const;
}

export type PublisherProof = {
  version: 1;
  reportHash: Hex;
  publisher: Address;
  signature: Hex;
};

export function parseProof(text: string): PublisherProof {
  const proof = JSON.parse(text) as Partial<PublisherProof> | null;
  const publisher = parsePublisher(proof?.publisher);
  if (proof?.version !== 1 || !publisher || !isDigest(proof.reportHash) ||
    typeof proof.signature !== 'string' || !/^0x(?:[\da-f]{2})+$/i.test(proof.signature) ||
    proof.signature.length > 8194) throw new Error('Invalid publisher proof');
  return { version: 1, publisher, reportHash: proof.reportHash.toLowerCase() as Hex, signature: proof.signature };
}

export async function verifyPublisher(
  hash: Hex, proof: PublisherProof | undefined, expected: Address,
  verify: (proof: PublisherProof) => Promise<boolean>,
) {
  if (!proof) return 'no-proof';
  if (hash !== proof.reportHash) return 'report-mismatch';
  if (expected !== proof.publisher) return 'publisher-mismatch';
  return await verify(proof) ? 'valid' : 'invalid-signature';
}
