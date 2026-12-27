/**
 * Key Custodian — dev/MVP implementation.
 *
 * In production, the KC is a separate organization running its own service,
 * with K stored in an HSM. For dev, K is held in memory in this process, keyed
 * by exam ID. The KC releases K only when the EB instructs it to, signing
 * the release and writing to the Public Log.
 *
 * IMPORTANT: this is *not* a substitute for a real KC. Co-locating KC with EB
 * collapses the trust separation that the protocol depends on. Real
 * deployments MUST run KC in a separate organization.
 */

import {
  initCrypto,
  crypto as cryptoLib,
} from "@sealedexam/shared";
import type { DevKeys } from "./devKeys.js";

interface EscrowedKey {
  /** The decryption key K, sealed under KC's box public key. */
  sealedK: Uint8Array;
  /** When the AB handed it to us. */
  receivedAt: string;
  /** When (if) we released it. */
  releasedAt?: string;
}

const escrow = new Map<string, EscrowedKey>();

export async function escrowSealedKey(
  examId: string,
  sealedKHex: string,
): Promise<void> {
  await initCrypto();
  escrow.set(examId, {
    sealedK: cryptoLib.fromHex(sealedKHex),
    receivedAt: new Date().toISOString(),
  });
}

/**
 * Release K for an exam. Decrypts the AB-sealed envelope inside the KC and
 * re-emits K. Returns the raw key plus a KC signature over the release
 * payload.
 */
export async function releaseKey(
  examId: string,
  devKeys: DevKeys,
): Promise<{ k: Uint8Array; kcSignature: Uint8Array; releasedAt: string }> {
  await initCrypto();
  const entry = escrow.get(examId);
  if (!entry) {
    throw new Error(`no escrowed key for exam ${examId}`);
  }
  if (entry.releasedAt) {
    throw new Error(`key for exam ${examId} already released at ${entry.releasedAt}`);
  }

  const k = cryptoLib.sealBoxOpen(
    entry.sealedK,
    cryptoLib.fromHex(devKeys.kc.boxPublicKey),
    cryptoLib.fromHex(devKeys.kc.boxPrivateKey),
  );

  const releasedAt = new Date().toISOString();
  entry.releasedAt = releasedAt;

  // Sign over hash(examId || releasedAt || k) so verifiers can confirm
  // the released key matches the signed timestamp.
  const payload = new TextEncoder().encode(`${examId}\x1f${releasedAt}\x1f`);
  const buf = new Uint8Array(payload.length + k.length);
  buf.set(payload, 0);
  buf.set(k, payload.length);
  const digest = cryptoLib.hash(buf);
  const kcSignature = cryptoLib.sign(digest, cryptoLib.fromHex(devKeys.kc.privateKey));

  return { k, kcSignature, releasedAt };
}

/** For tests / dev observability only. */
export function inspectEscrow(): { examId: string; receivedAt: string; releasedAt?: string }[] {
  return Array.from(escrow.entries()).map(([examId, e]) => ({
    examId,
    receivedAt: e.receivedAt,
    releasedAt: e.releasedAt,
  }));
}
