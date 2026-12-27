/**
 * Sealed-blob distribution endpoint. Serves the ciphertext bytes for an
 * exam to any registered candidate.
 *
 * In production this is a CDN-fronted, signed-URL gated bucket. The dev
 * server just streams from disk.
 */

import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import { getDb } from "../db.js";
import { config } from "../config.js";

export const blobRouter: Router = Router();

blobRouter.get("/exam/:examId/blob", (req, res) => {
  const { examId } = req.params;
  const exam = getDb().prepare("SELECT * FROM exams WHERE exam_id = ?").get(examId);
  if (!exam) {
    return res.status(404).json({ error: "exam_not_found" });
  }

  const blobPath = path.join(config.blobDir, `${examId}.bin`);
  if (!fs.existsSync(blobPath)) {
    return res.status(404).json({ error: "blob_not_found" });
  }
  const stat = fs.statSync(blobPath);
  res.setHeader("Content-Type", "application/octet-stream");
  res.setHeader("Content-Length", String(stat.size));
  res.setHeader("Cache-Control", "public, max-age=86400, immutable");
  const stream = fs.createReadStream(blobPath);
  stream.pipe(res);
});

blobRouter.get("/exam/:examId/manifest", (req, res) => {
  const { examId } = req.params;
  const exam = getDb()
    .prepare("SELECT * FROM exams WHERE exam_id = ?")
    .get(examId) as
    | {
        exam_id: string;
        paper_version: number;
        sealed_at: string;
        blob_sha256: string;
        ab_public_key: string;
        ab_signature: string;
        nonce: string;
        ad: string;
        t0: string;
        t1: string;
        status: string;
      }
    | undefined;
  if (!exam) {
    return res.status(404).json({ error: "exam_not_found" });
  }
  return res.json({
    examId: exam.exam_id,
    paperVersion: exam.paper_version,
    sealedAt: exam.sealed_at,
    blobSha256: exam.blob_sha256,
    abPublicKey: exam.ab_public_key,
    abSignature: exam.ab_signature,
    nonce: exam.nonce,
    ad: exam.ad,
    t0: exam.t0,
    t1: exam.t1,
    status: exam.status,
  });
});
