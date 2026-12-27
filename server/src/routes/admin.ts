/**
 * Admin endpoints used by /scripts/seal-paper.ts to register a sealed paper
 * with the EB. In production, this is gated by mTLS or signed admin tokens;
 * in dev it's open and intended to be called from localhost only.
 */

import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { initCrypto, crypto as cryptoLib, publiclog } from "@sealedexam/shared";
import { config } from "../config.js";
import { getDb } from "../db.js";
import { escrowSealedKey } from "../kc.js";
import { loadOrCreateDevKeys } from "../devKeys.js";
import { getPublicLog } from "../log.js";

const RegisterExamReq = z.object({
  examId: z.string().min(1),
  paperVersion: z.number().int().nonnegative(),
  sealedAt: z.string(),
  ciphertextHex: z.string().regex(/^[0-9a-f]+$/i),
  nonceHex: z.string().regex(/^[0-9a-f]{48}$/i),
  adHex: z.string().regex(/^[0-9a-f]*$/i),
  abPublicKey: z.string().regex(/^[0-9a-f]{64}$/i),
  abSignature: z.string().regex(/^[0-9a-f]{128}$/i),
  /** Sealed K (sealed-box ciphertext under KC's box public key). */
  sealedKHex: z.string().regex(/^[0-9a-f]+$/i),
  t0: z.string(),
  t1: z.string(),
});

export const adminRouter: Router = Router();

adminRouter.post("/admin/register-exam", async (req, res) => {
  await initCrypto();
  const parsed = RegisterExamReq.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_request", detail: parsed.error.format() });
  }
  const d = parsed.data;

  fs.mkdirSync(config.blobDir, { recursive: true });
  const blobBytes = cryptoLib.fromHex(d.ciphertextHex);
  const blobSha = cryptoLib.toHex(cryptoLib.hash(blobBytes));
  const blobPath = path.join(config.blobDir, `${d.examId}.bin`);
  fs.writeFileSync(blobPath, blobBytes);

  try {
    getDb()
      .prepare(
        `INSERT INTO exams (exam_id, paper_version, sealed_at, blob_sha256,
          ab_public_key, ab_signature, nonce, ad, t0, t1, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SEALED')`,
      )
      .run(
        d.examId,
        d.paperVersion,
        d.sealedAt,
        blobSha,
        d.abPublicKey,
        d.abSignature,
        d.nonceHex,
        d.adHex,
        d.t0,
        d.t1,
      );
  } catch (e) {
    const msg = (e as Error).message;
    if (msg.includes("UNIQUE")) {
      return res.status(409).json({ error: "exam_already_registered" });
    }
    throw e;
  }

  await escrowSealedKey(d.examId, d.sealedKHex);

  const devKeys = await loadOrCreateDevKeys();
  const log = getPublicLog(devKeys);
  log.append({
    type: "PAPER_SEALED",
    examId: d.examId,
    payload: blobSha,
  });

  return res.json({ examId: d.examId, blobSha256: blobSha, status: "SEALED" });
});

adminRouter.get("/admin/exams", (_req, res) => {
  const rows = getDb()
    .prepare("SELECT exam_id, paper_version, sealed_at, t0, t1, status FROM exams")
    .all();
  res.json({ exams: rows });
});

adminRouter.get("/admin/log/head", async (_req, res) => {
  const devKeys = await loadOrCreateDevKeys();
  const log = getPublicLog(devKeys);
  res.json({ sth: log.signedTreeHead(), size: log.size() });
});
