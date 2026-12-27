/**
 * Key drop endpoints.
 *
 * Two surfaces:
 *   - Admin-only `POST /exam/:examId/release` triggers the KC release at T0.
 *     In production this is gated by EB admin credentials and a scheduled job.
 *     In dev, it's an open endpoint guarded by config.
 *   - `GET /exam/:examId/key` returns the released KeyRelease envelope to a
 *     registered candidate client, together with the Public Log inclusion
 *     proof.
 */

import { Router } from "express";
import {
  initCrypto,
  crypto as cryptoLib,
  publiclog,
  type KeyRelease,
} from "@sealedexam/shared";
import { getDb } from "../db.js";
import { loadOrCreateDevKeys } from "../devKeys.js";
import { releaseKey } from "../kc.js";
import { getPublicLog } from "../log.js";

export const keyDropRouter: Router = Router();

interface Released {
  k: Uint8Array;
  releasedAt: string;
  kcSignature: Uint8Array;
  logProofIndex: number;
}

const released = new Map<string, Released>();

keyDropRouter.post("/exam/:examId/release", async (req, res) => {
  await initCrypto();
  const { examId } = req.params;
  const exam = getDb()
    .prepare("SELECT * FROM exams WHERE exam_id = ?")
    .get(examId) as { exam_id: string; status: string; t0: string } | undefined;
  if (!exam) return res.status(404).json({ error: "exam_not_found" });
  if (released.has(examId)) {
    return res.status(409).json({ error: "already_released" });
  }
  if (Date.parse(exam.t0) > Date.now()) {
    // Allow forcing in dev via ?force=1; production never does this.
    if (req.query["force"] !== "1") {
      return res.status(425).json({ error: "before_t0", t0: exam.t0 });
    }
  }

  const devKeys = await loadOrCreateDevKeys();
  const { k, kcSignature, releasedAt } = await releaseKey(examId, devKeys);

  const log = getPublicLog(devKeys);
  const releasePayload = cryptoLib.toHex(cryptoLib.hash(k));
  const { proof } = log.append({
    type: "KEY_RELEASED",
    examId,
    payload: releasePayload,
  });

  released.set(examId, {
    k,
    releasedAt,
    kcSignature,
    logProofIndex: proof.leafIndex,
  });
  getDb()
    .prepare("UPDATE exams SET status = 'KEY_RELEASED' WHERE exam_id = ?")
    .run(examId);

  return res.json({ examId, releasedAt, treeSize: proof.treeSize });
});

keyDropRouter.get("/exam/:examId/key", async (req, res) => {
  await initCrypto();
  const { examId } = req.params;
  const r = released.get(examId);
  if (!r) {
    const exam = getDb()
      .prepare("SELECT t0 FROM exams WHERE exam_id = ?")
      .get(examId) as { t0: string } | undefined;
    return res.status(425).json({
      error: "not_yet_released",
      t0: exam?.t0 ?? null,
    });
  }
  const devKeys = await loadOrCreateDevKeys();
  const log = getPublicLog(devKeys);
  const freshProof = log.proveAt(r.logProofIndex);

  // For v1 the envelope is K itself. v1.x will wrap K under a deployment
  // release envelope key; see PROTOCOL.md §5.4.2.
  const envelope: KeyRelease = {
    protocolVersion: 0x01,
    examId,
    releasedAt: r.releasedAt,
    keyEnvelope: cryptoLib.toHex(r.k),
    kcSignature: cryptoLib.toHex(r.kcSignature),
    kcPublicKey: devKeys.kc.publicKey,
    logProof: freshProof,
  };
  res.json({ keyRelease: envelope });
});

/** Internal: expose the in-memory release map for the submission service. */
export function getReleasedKey(examId: string): Uint8Array | undefined {
  return released.get(examId)?.k;
}
