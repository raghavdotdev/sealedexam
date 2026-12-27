/**
 * SealedExam cryptographic primitives.
 *
 * Every primitive used in the protocol funnels through this module. There is
 * no other place in the codebase that should reach for libsodium directly.
 * If you find yourself writing `sodium.crypto_*` outside this file, stop, and
 * add a function here instead.
 *
 * See /docs/PROTOCOL.md §4 for the canonical primitive choices.
 */

import sodium from "libsodium-wrappers";

let ready = false;

/**
 * Initialize libsodium. Must be awaited before any crypto call in this module.
 * Idempotent.
 */
export async function initCrypto(): Promise<void> {
  if (ready) return;
  await sodium.ready;
  ready = true;
}

function ensureReady(): void {
  if (!ready) {
    throw new Error("crypto not initialized; await initCrypto() first");
  }
}

// --------------------------------------------------------------------------
// Hex utilities
// --------------------------------------------------------------------------

export function toHex(bytes: Uint8Array): string {
  ensureReady();
  return sodium.to_hex(bytes);
}

export function fromHex(hex: string): Uint8Array {
  ensureReady();
  return sodium.from_hex(hex);
}

export function randomBytes(n: number): Uint8Array {
  ensureReady();
  return sodium.randombytes_buf(n);
}

// --------------------------------------------------------------------------
// Hashing — BLAKE2b-256
// --------------------------------------------------------------------------

export const HASH_BYTES = 32;

export function hash(input: Uint8Array): Uint8Array {
  ensureReady();
  return sodium.crypto_generichash(HASH_BYTES, input);
}

/**
 * Domain-separated hash: prepends a label so the same input under different
 * labels produces different digests. Use for canonical signatures over
 * structured payloads.
 */
export function labeledHash(label: string, input: Uint8Array): Uint8Array {
  const labelBytes = new TextEncoder().encode(label);
  const buf = new Uint8Array(labelBytes.length + 1 + input.length);
  buf.set(labelBytes, 0);
  buf[labelBytes.length] = 0x00;
  buf.set(input, labelBytes.length + 1);
  return hash(buf);
}

// --------------------------------------------------------------------------
// AEAD — XChaCha20-Poly1305
// --------------------------------------------------------------------------

export const AEAD_KEY_BYTES = 32;
export const AEAD_NONCE_BYTES = 24;

export interface AeadCiphertext {
  ciphertext: Uint8Array;
  nonce: Uint8Array;
}

export function aeadKeygen(): Uint8Array {
  ensureReady();
  return sodium.crypto_aead_xchacha20poly1305_ietf_keygen();
}

export function aeadSeal(
  key: Uint8Array,
  plaintext: Uint8Array,
  associatedData: Uint8Array,
): AeadCiphertext {
  ensureReady();
  const nonce = sodium.randombytes_buf(AEAD_NONCE_BYTES);
  const ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
    plaintext,
    associatedData,
    null,
    nonce,
    key,
  );
  return { ciphertext, nonce };
}

export function aeadOpen(
  key: Uint8Array,
  ciphertext: Uint8Array,
  nonce: Uint8Array,
  associatedData: Uint8Array,
): Uint8Array {
  ensureReady();
  return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
    null,
    ciphertext,
    associatedData,
    nonce,
    key,
  );
}

// --------------------------------------------------------------------------
// Signing — Ed25519
// --------------------------------------------------------------------------

export interface SigningKeyPair {
  publicKey: Uint8Array;
  privateKey: Uint8Array;
}

export const SIG_BYTES = 64;
export const ED25519_PUBLIC_KEY_BYTES = 32;
export const ED25519_PRIVATE_KEY_BYTES = 64;

export function signKeygen(): SigningKeyPair {
  ensureReady();
  const kp = sodium.crypto_sign_keypair();
  return { publicKey: kp.publicKey, privateKey: kp.privateKey };
}

export function sign(message: Uint8Array, privateKey: Uint8Array): Uint8Array {
  ensureReady();
  return sodium.crypto_sign_detached(message, privateKey);
}

export function verify(
  signature: Uint8Array,
  message: Uint8Array,
  publicKey: Uint8Array,
): boolean {
  ensureReady();
  try {
    return sodium.crypto_sign_verify_detached(signature, message, publicKey);
  } catch {
    return false;
  }
}

// --------------------------------------------------------------------------
// Sealed-box — used by AB to send K to KC at sealing time
// --------------------------------------------------------------------------

export interface BoxKeyPair {
  publicKey: Uint8Array;
  privateKey: Uint8Array;
}

export const X25519_PUBLIC_KEY_BYTES = 32;
export const X25519_PRIVATE_KEY_BYTES = 32;

export function boxKeygen(): BoxKeyPair {
  ensureReady();
  const kp = sodium.crypto_box_keypair();
  return { publicKey: kp.publicKey, privateKey: kp.privateKey };
}

export function sealBoxSeal(
  message: Uint8Array,
  recipientPublicKey: Uint8Array,
): Uint8Array {
  ensureReady();
  return sodium.crypto_box_seal(message, recipientPublicKey);
}

export function sealBoxOpen(
  ciphertext: Uint8Array,
  recipientPublicKey: Uint8Array,
  recipientPrivateKey: Uint8Array,
): Uint8Array {
  ensureReady();
  return sodium.crypto_box_seal_open(
    ciphertext,
    recipientPublicKey,
    recipientPrivateKey,
  );
}

// --------------------------------------------------------------------------
// Secure memory hygiene
// --------------------------------------------------------------------------

/**
 * Zero a buffer in place. The runtime may still keep copies around — call sites
 * should treat this as best-effort hygiene, not a memory guarantee.
 */
export function zeroize(buf: Uint8Array): void {
  buf.fill(0);
}
