/**
 * Dev script: seal a paper, register it with the running server, escrow K
 * at the (in-process) Key Custodian. Run via:
 *
 *   npm run seal-paper -- --paper ./mock-paper.json --exam EXAM-2026-01 \
 *     --t0 "2026-06-15T09:00:00Z" --duration-min 60 \
 *     --server http://localhost:4000
 *
 * Defaults to mock-paper.json + EXAM-DEV + T0 = now+5min when run with no
 * arguments, to make `npm run seal-paper` from a cold checkout produce a
 * usable end-to-end exam.
 *
 * DEV ONLY: this script reads the dev keyring from disk to act as the AB.
 * In production, the AB is on an air-gapped machine, and its private key
 * never appears outside that machine.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initCrypto, crypto as cryptoLib } from "@sealedexam/shared";

interface Args {
  paper: string;
  examId: string;
  t0: string;
  durationMin: number;
  server: string;
  devKeys: string;
}

function parseArgs(): Args {
  const argv = process.argv.slice(2);
  const get = (k: string, fallback: string): string => {
    const i = argv.indexOf(`--${k}`);
    if (i === -1) return fallback;
    const v = argv[i + 1];
    if (!v) throw new Error(`missing value for --${k}`);
    return v;
  };
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, "../..");
  return {
    paper: get("paper", path.resolve(here, "../mock-paper.json")),
    examId: get("exam", "EXAM-DEV"),
    t0: get("t0", new Date(Date.now() + 5 * 60 * 1000).toISOString()),
    durationMin: parseInt(get("duration-min", "60"), 10),
    server: get("server", "http://localhost:4000"),
    devKeys: get("dev-keys", path.resolve(repoRoot, "server/data/dev-keys.json")),
  };
}

interface DevKeyring {
  ab: { publicKey: string; privateKey: string };
  kc: { boxPublicKey: string };
}

function loadDevKeyring(p: string): DevKeyring {
  if (!fs.existsSync(p)) {
    throw new Error(
      `dev keyring not found at ${p}.\n` +
        `Boot the server once (\`npm run dev:server\`) to generate it, then re-run.`,
    );
  }
  return JSON.parse(fs.readFileSync(p, "utf8")) as DevKeyring;
}

async function main(): Promise<void> {
  await initCrypto();
  const args = parseArgs();

  const paperPlaintext = fs.readFileSync(args.paper);
  const sealedAt = new Date().toISOString();
  const t1 = new Date(Date.parse(args.t0) + args.durationMin * 60 * 1000).toISOString();

  const devKeys = loadDevKeyring(args.devKeys);

  // 1. Generate K.
  const K = cryptoLib.aeadKeygen();

  // 2. Build associated data deterministically.
  const ad = new TextEncoder().encode(
    JSON.stringify({ examId: args.examId, sealedAt, paperVersion: 1 }),
  );

  // 3. Seal the paper with K.
  const { ciphertext, nonce } = cryptoLib.aeadSeal(K, paperPlaintext, ad);

  // 4. Sign over hash of canonical payload.
  const sigPayload = new TextEncoder().encode(
    [
      "sealedexam.paper.v1",
      args.examId,
      sealedAt,
      cryptoLib.toHex(cryptoLib.hash(ciphertext)),
      cryptoLib.toHex(cryptoLib.hash(ad)),
    ].join("\x1f"),
  );
  const abSignature = cryptoLib.sign(
    cryptoLib.hash(sigPayload),
    cryptoLib.fromHex(devKeys.ab.privateKey),
  );

  // 5. Wrap K for the KC.
  const sealedK = cryptoLib.sealBoxSeal(
    K,
    cryptoLib.fromHex(devKeys.kc.boxPublicKey),
  );

  // 6. Zero K locally — the AB no longer holds it.
  cryptoLib.zeroize(K);

  // 7. POST to the EB admin endpoint.
  const body = {
    examId: args.examId,
    paperVersion: 1,
    sealedAt,
    ciphertextHex: cryptoLib.toHex(ciphertext),
    nonceHex: cryptoLib.toHex(nonce),
    adHex: cryptoLib.toHex(ad),
    abPublicKey: devKeys.ab.publicKey,
    abSignature: cryptoLib.toHex(abSignature),
    sealedKHex: cryptoLib.toHex(sealedK),
    t0: args.t0,
    t1,
  };

  const res = await fetch(`${args.server}/admin/register-exam`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`register-exam failed (${res.status}): ${text}`);
  }
  const result = (await res.json()) as { examId: string; blobSha256: string };
  console.log("Sealed and registered.");
  console.log(`  examId:      ${result.examId}`);
  console.log(`  blobSha256:  ${result.blobSha256}`);
  console.log(`  T0:          ${args.t0}`);
  console.log(`  T1:          ${t1}`);
  console.log("");
  console.log(`Next: trigger release at T0 with`);
  console.log(`  curl -X POST ${args.server}/exam/${result.examId}/release`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
