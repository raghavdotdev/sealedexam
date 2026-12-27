/**
 * Decryption-side of the protocol: take the manifest + downloaded blob + the
 * KeyRelease from the server, verify everything, and produce the plaintext
 * paper. The plaintext is returned as a Uint8Array; the caller renders it
 * but MUST NOT persist it.
 *
 * See PROTOCOL.md §5.5.
 */

import {
  crypto as cryptoLib,
  publiclog,
  type KeyRelease,
} from "@sealedexam/shared";
import type { ExamManifest } from "./api.js";

export type UnsealError =
  | { kind: "AB_SIGNATURE_INVALID" }
  | { kind: "LOG_PROOF_INVALID" }
  | { kind: "BLOB_HASH_MISMATCH" }
  | { kind: "AEAD_OPEN_FAILED"; detail: string };

export interface UnsealOk {
  ok: true;
  paper: Uint8Array;
}

export interface UnsealFail {
  ok: false;
  error: UnsealError;
}

export type UnsealResult = UnsealOk | UnsealFail;

export function unsealPaper(input: {
  manifest: ExamManifest;
  blob: Uint8Array;
  keyRelease: KeyRelease;
}): UnsealResult {
  const { manifest, blob, keyRelease } = input;

  // 1. Verify the blob matches the manifest hash.
  const observedSha = cryptoLib.toHex(cryptoLib.hash(blob));
  if (observedSha !== manifest.blobSha256) {
    return { ok: false, error: { kind: "BLOB_HASH_MISMATCH" } };
  }

  // 2. Verify the AB signature over the sealing payload.
  const sigPayload = new TextEncoder().encode(
    [
      "sealedexam.paper.v1",
      manifest.examId,
      manifest.sealedAt,
      observedSha,
      cryptoLib.toHex(cryptoLib.hash(cryptoLib.fromHex(manifest.ad))),
    ].join("\x1f"),
  );
  const abOk = cryptoLib.verify(
    cryptoLib.fromHex(manifest.abSignature),
    cryptoLib.hash(sigPayload),
    cryptoLib.fromHex(manifest.abPublicKey),
  );
  if (!abOk) {
    return { ok: false, error: { kind: "AB_SIGNATURE_INVALID" } };
  }

  // 3. Verify the Public Log inclusion proof for the key release.
  // The leaf we expect: hash(K) appears in a KEY_RELEASED record for this
  // exam. We reconstruct the canonical leaf bytes and call verifyInclusion.
  const proof = keyRelease.logProof;
  const expectedPayload = cryptoLib.toHex(
    cryptoLib.hash(cryptoLib.fromHex(keyRelease.keyEnvelope)),
  );
  const leafBytes = canonicalLogLeafBytes({
    type: "KEY_RELEASED",
    examId: keyRelease.examId,
    payload: expectedPayload,
    sequence: proof.leafIndex,
  });
  // Compute the leaf hash exactly as the log does.
  const leaf = cryptoLib.labeledHash("sealedexam.log.leaf", leafBytes);
  const logOk = publiclog.verifyInclusion(proof, leaf);
  if (!logOk) {
    return { ok: false, error: { kind: "LOG_PROOF_INVALID" } };
  }

  // 4. AEAD-decrypt the paper.
  try {
    const paper = cryptoLib.aeadOpen(
      cryptoLib.fromHex(keyRelease.keyEnvelope),
      blob,
      cryptoLib.fromHex(manifest.nonce),
      cryptoLib.fromHex(manifest.ad),
    );
    return { ok: true, paper };
  } catch (e) {
    return {
      ok: false,
      error: { kind: "AEAD_OPEN_FAILED", detail: (e as Error).message },
    };
  }
}

function canonicalLogLeafBytes(record: {
  type: string;
  examId: string;
  payload: string;
  sequence: number;
}): Uint8Array {
  const parts = [record.type, record.examId, record.payload, String(record.sequence)];
  return new TextEncoder().encode(parts.join("\x1f"));
}
