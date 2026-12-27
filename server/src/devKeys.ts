/**
 * Dev keyring. Generates and persists Ed25519/X25519 keypairs for the four
 * protocol actors (AB, EB, KC, Log) so the server can boot from cold in dev
 * without a separate KMS.
 *
 * NEVER use this code path in production. Production keys live in HSMs and
 * are loaded via secrets management, not from JSON on disk.
 */

import fs from "node:fs";
import path from "node:path";
import {
  initCrypto,
  crypto as cryptoLib,
} from "@sealedexam/shared";
import { config } from "./config.js";

export interface DevKeys {
  ab: { publicKey: string; privateKey: string }; // Ed25519, sealing signatures
  eb: { publicKey: string; privateKey: string }; // Ed25519, EB signatures
  kc: {
    publicKey: string;
    privateKey: string;
    boxPublicKey: string;
    boxPrivateKey: string;
  };
  log: { publicKey: string; privateKey: string };
}

let cached: DevKeys | undefined;

export async function loadOrCreateDevKeys(): Promise<DevKeys> {
  if (cached) return cached;
  await initCrypto();

  if (fs.existsSync(config.devKeysPath)) {
    const raw = fs.readFileSync(config.devKeysPath, "utf8");
    cached = JSON.parse(raw) as DevKeys;
    return cached;
  }

  const ab = cryptoLib.signKeygen();
  const eb = cryptoLib.signKeygen();
  const kcSign = cryptoLib.signKeygen();
  const kcBox = cryptoLib.boxKeygen();
  const log = cryptoLib.signKeygen();

  cached = {
    ab: {
      publicKey: cryptoLib.toHex(ab.publicKey),
      privateKey: cryptoLib.toHex(ab.privateKey),
    },
    eb: {
      publicKey: cryptoLib.toHex(eb.publicKey),
      privateKey: cryptoLib.toHex(eb.privateKey),
    },
    kc: {
      publicKey: cryptoLib.toHex(kcSign.publicKey),
      privateKey: cryptoLib.toHex(kcSign.privateKey),
      boxPublicKey: cryptoLib.toHex(kcBox.publicKey),
      boxPrivateKey: cryptoLib.toHex(kcBox.privateKey),
    },
    log: {
      publicKey: cryptoLib.toHex(log.publicKey),
      privateKey: cryptoLib.toHex(log.privateKey),
    },
  };

  fs.mkdirSync(path.dirname(config.devKeysPath), { recursive: true });
  fs.writeFileSync(config.devKeysPath, JSON.stringify(cached, null, 2));
  // Best-effort restrict perms.
  try {
    fs.chmodSync(config.devKeysPath, 0o600);
  } catch {
    /* ignore on systems that don't support chmod */
  }
  return cached;
}
