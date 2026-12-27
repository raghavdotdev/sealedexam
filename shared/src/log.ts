/**
 * Public Log — minimal RFC-6962-style append-only Merkle log.
 *
 * This is the reference implementation of the Public Log primitive used by
 * the protocol. It is intentionally simple: an array of records, a Merkle
 * tree over their canonical-encoded leaves, a signed tree head.
 *
 * Production deployments will run this as a dedicated, witnessed service.
 * For dev and tests, the in-memory implementation here is sufficient.
 *
 * See /docs/PROTOCOL.md §6.
 */

import {
  HASH_BYTES,
  hash,
  labeledHash,
  sign,
  toHex,
  type SigningKeyPair,
} from "./crypto.js";
import type {
  LogRecord,
  LogRecordType,
  MerkleInclusionProof,
  SignedTreeHead,
} from "./protocol.js";

const LEAF_PREFIX = "sealedexam.log.leaf";
const NODE_PREFIX = "sealedexam.log.node";
const STH_PREFIX = "sealedexam.log.sth";

function canonicalLeafBytes(record: Omit<LogRecord, "operatorSignature">): Uint8Array {
  // Canonical encoding: fixed-order fields concatenated with 0x1F separators.
  // CBOR would be more correct; this is sufficient for the reference impl.
  //
  // v0.1 note: recordedAt is intentionally NOT committed in the leaf — it
  // lives in the SignedTreeHead and is bound to the proof through the root
  // hash. v1.x will revisit this once the witness model is finalized.
  const parts = [
    record.type,
    record.examId,
    record.payload,
    String(record.sequence),
  ];
  return new TextEncoder().encode(parts.join("\x1f"));
}

function leafHash(bytes: Uint8Array): Uint8Array {
  return labeledHash(LEAF_PREFIX, bytes);
}

function nodeHash(left: Uint8Array, right: Uint8Array): Uint8Array {
  const buf = new Uint8Array(left.length + right.length);
  buf.set(left, 0);
  buf.set(right, left.length);
  return labeledHash(NODE_PREFIX, buf);
}

/**
 * Compute the Merkle root over an ordered list of leaf hashes. RFC-6962
 * uses a specific decomposition; we follow the same pattern.
 */
function computeRoot(leaves: Uint8Array[]): Uint8Array {
  if (leaves.length === 0) {
    return new Uint8Array(HASH_BYTES);
  }
  if (leaves.length === 1) {
    const only = leaves[0];
    if (!only) throw new Error("unreachable");
    return only;
  }
  // Largest power of two strictly less than n.
  let k = 1;
  while (k * 2 < leaves.length) k *= 2;
  const left = computeRoot(leaves.slice(0, k));
  const right = computeRoot(leaves.slice(k));
  return nodeHash(left, right);
}

function inclusionPath(leaves: Uint8Array[], index: number): Uint8Array[] {
  if (leaves.length <= 1) return [];
  let k = 1;
  while (k * 2 < leaves.length) k *= 2;
  if (index < k) {
    const right = computeRoot(leaves.slice(k));
    return [...inclusionPath(leaves.slice(0, k), index), right];
  } else {
    const left = computeRoot(leaves.slice(0, k));
    return [...inclusionPath(leaves.slice(k), index - k), left];
  }
}

/** In-memory append-only Merkle log. Reference implementation only. */
export class PublicLog {
  private readonly records: LogRecord[] = [];
  private readonly leafHashes: Uint8Array[] = [];

  constructor(private readonly operator: SigningKeyPair) {}

  size(): number {
    return this.records.length;
  }

  /**
   * Append a record. Returns the canonical record (with operator signature
   * filled in) and an inclusion proof at the new tree size.
   */
  append(input: {
    type: LogRecordType;
    examId: string;
    payload: string;
  }): { record: LogRecord; proof: MerkleInclusionProof } {
    const recordedAt = new Date().toISOString();
    const sequence = this.records.length;

    const unsigned: Omit<LogRecord, "operatorSignature"> = {
      type: input.type,
      examId: input.examId,
      payload: input.payload,
      recordedAt,
      sequence,
    };
    const leafBytes = canonicalLeafBytes(unsigned);
    const leaf = leafHash(leafBytes);
    const operatorSignature = toHex(sign(leaf, this.operator.privateKey));

    const record: LogRecord = { ...unsigned, operatorSignature };
    this.records.push(record);
    this.leafHashes.push(leaf);

    const proof = this.proveAt(sequence);
    return { record, proof };
  }

  /** Build an inclusion proof for an existing leaf at index `i`. */
  proveAt(i: number): MerkleInclusionProof {
    if (i < 0 || i >= this.leafHashes.length) {
      throw new Error(`leaf index ${i} out of bounds (size=${this.leafHashes.length})`);
    }
    const path = inclusionPath(this.leafHashes, i).map(toHex);
    return {
      leafIndex: i,
      treeSize: this.leafHashes.length,
      path,
      signedTreeHead: this.signedTreeHead(),
    };
  }

  signedTreeHead(): SignedTreeHead {
    const root = computeRoot(this.leafHashes);
    const signedAt = new Date().toISOString();
    const msg = canonicalSthBytes(this.leafHashes.length, root, signedAt);
    const operatorSignature = toHex(sign(msg, this.operator.privateKey));
    return {
      treeSize: this.leafHashes.length,
      rootHash: toHex(root),
      signedAt,
      operatorSignature,
      operatorPublicKey: toHex(this.operator.publicKey),
    };
  }
}

function canonicalSthBytes(
  treeSize: number,
  root: Uint8Array,
  signedAt: string,
): Uint8Array {
  const head = new TextEncoder().encode(`${STH_PREFIX}\x1f${treeSize}\x1f${signedAt}\x1f`);
  const buf = new Uint8Array(head.length + root.length);
  buf.set(head, 0);
  buf.set(root, head.length);
  return buf;
}

/**
 * Verify a Merkle inclusion proof. This is what a candidate client (or any
 * external auditor) calls to confirm a record exists in the log.
 *
 * Implements RFC 6962 §2.1.1 audit-path verification. The path order is
 * inner-first (leaf-adjacent sibling at path[0]).
 */
export function verifyInclusion(
  proof: MerkleInclusionProof,
  leaf: Uint8Array,
): boolean {
  if (proof.leafIndex < 0 || proof.leafIndex >= proof.treeSize) return false;
  if (proof.treeSize === 0) return false;

  let fn = proof.leafIndex;
  let sn = proof.treeSize - 1;
  let r = leaf;

  for (const siblingHex of proof.path) {
    if (sn === 0) return false; // path is longer than the proof requires
    const sibling = hexToBytes(siblingHex);
    if (fn % 2 === 1 || fn === sn) {
      // Sibling is on the left of r.
      r = nodeHash(sibling, r);
      while (fn % 2 === 0) {
        fn = Math.floor(fn / 2);
        sn = Math.floor(sn / 2);
      }
    } else {
      // Sibling is on the right of r.
      r = nodeHash(r, sibling);
    }
    fn = Math.floor(fn / 2);
    sn = Math.floor(sn / 2);
  }

  if (sn !== 0) return false; // path was shorter than the proof requires
  const expected = hexToBytes(proof.signedTreeHead.rootHash);
  if (expected.length !== r.length) return false;
  for (let i = 0; i < r.length; i++) {
    if (r[i] !== expected[i]) return false;
  }
  return true;
}

function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0) throw new Error("invalid hex length");
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  return out;
}

/** Helper for callers that need the public leaf hash of a record. */
export function recordLeafHash(record: LogRecord): Uint8Array {
  const { operatorSignature: _ignored, ...unsigned } = record;
  return leafHash(canonicalLeafBytes(unsigned));
}
