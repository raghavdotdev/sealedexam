/**
 * Candidate identity. In production, the candidate's signing key is the
 * WebAuthn credential created on registration; signing happens via
 * navigator.credentials.get() and the server verifies the WebAuthn
 * assertion.
 *
 * For dev/MVP we synthesize a deterministic Ed25519 keypair seeded by the
 * candidate ID. This lets the protocol round-trip end-to-end without the
 * full WebAuthn ceremony. The server-side signature verification path is
 * already a generic Ed25519 verify; swapping in WebAuthn changes only the
 * client.
 */

import { crypto as cryptoLib } from "@sealedexam/shared";

const STORAGE_KEY = "sealedexam.candidate.identity";

interface StoredIdentity {
  candidateId: string;
  publicKeyHex: string;
  privateKeyHex: string;
}

export interface CandidateIdentity {
  candidateId: string;
  publicKey: Uint8Array;
  privateKey: Uint8Array;
}

export function loadOrCreateIdentity(candidateId: string): CandidateIdentity {
  const existing = localStorage.getItem(STORAGE_KEY);
  if (existing) {
    const parsed = JSON.parse(existing) as StoredIdentity;
    if (parsed.candidateId === candidateId) {
      return {
        candidateId,
        publicKey: cryptoLib.fromHex(parsed.publicKeyHex),
        privateKey: cryptoLib.fromHex(parsed.privateKeyHex),
      };
    }
  }
  const kp = cryptoLib.signKeygen();
  const stored: StoredIdentity = {
    candidateId,
    publicKeyHex: cryptoLib.toHex(kp.publicKey),
    privateKeyHex: cryptoLib.toHex(kp.privateKey),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  return { candidateId, publicKey: kp.publicKey, privateKey: kp.privateKey };
}

export function signAnswerPayload(
  identity: CandidateIdentity,
  fields: {
    protocolVersion: 0x01;
    examId: string;
    candidateId: string;
    questionId: string;
    payload: string;
    submittedAt: string;
    nonce: string;
  },
): string {
  const canonical = [
    "sealedexam.answer.v1",
    String(fields.protocolVersion),
    fields.examId,
    fields.candidateId,
    fields.questionId,
    fields.payload,
    fields.submittedAt,
    fields.nonce,
  ].join("\x1f");
  const sig = cryptoLib.sign(
    new TextEncoder().encode(canonical),
    identity.privateKey,
  );
  return cryptoLib.toHex(sig);
}
