/**
 * Submission endpoint. Accepts signed answers from the candidate client.
 *
 * The protocol guarantees: a SignedAnswer is verifiable as having been signed
 * by the registered WebAuthn credential. The server validates the signature
 * here in dev using Ed25519 (the dev client uses a deterministic Ed25519 key
 * in place of a real WebAuthn credential). Production swaps in WebAuthn
 * assertion verification.
 */

import { Router } from "express";
import { z } from "zod";
import {
  initCrypto,
  crypto as cryptoLib,
  type SignedAnswer,
} from "@sealedexam/shared";
import { getDb, type CandidateRow } from "../db.js";

const AnswerReq = z.object({
  protocolVersion: z.literal(0x01),
  examId: z.string(),
  candidateId: z.string(),
  questionId: z.string(),
  payload: z.string().regex(/^[0-9a-f]*$/i),
  submittedAt: z.string(),
  nonce: z.string().regex(/^[0-9a-f]{32}$/i),
  candidateSignature: z.string().regex(/^[0-9a-f]{128}$/i),
});

export const submissionRouter: Router = Router();

submissionRouter.post("/exam/:examId/answer", async (req, res) => {
  await initCrypto();
  const parsed = AnswerReq.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_request", detail: parsed.error.format() });
  }
  const answer = parsed.data as SignedAnswer;
  if (req.params["examId"] !== answer.examId) {
    return res.status(400).json({ error: "exam_mismatch" });
  }

  const candidate = getDb()
    .prepare("SELECT * FROM candidates WHERE candidate_id = ? AND exam_id = ?")
    .get(answer.candidateId, answer.examId) as CandidateRow | undefined;
  if (!candidate) {
    return res.status(403).json({ error: "candidate_not_registered" });
  }

  // Verify the signature against the registered public key.
  const canonical = [
    "sealedexam.answer.v1",
    String(answer.protocolVersion),
    answer.examId,
    answer.candidateId,
    answer.questionId,
    answer.payload,
    answer.submittedAt,
    answer.nonce,
  ].join("\x1f");
  const ok = cryptoLib.verify(
    cryptoLib.fromHex(answer.candidateSignature),
    new TextEncoder().encode(canonical),
    cryptoLib.fromHex(candidate.webauthn_public_key),
  );
  if (!ok) {
    return res.status(403).json({ error: "signature_invalid" });
  }

  try {
    getDb()
      .prepare(
        `INSERT INTO answers (exam_id, candidate_id, question_id, payload,
          submitted_at, nonce, candidate_signature, received_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        answer.examId,
        answer.candidateId,
        answer.questionId,
        answer.payload,
        answer.submittedAt,
        answer.nonce,
        answer.candidateSignature,
        new Date().toISOString(),
      );
  } catch (e) {
    const msg = (e as Error).message;
    if (msg.includes("UNIQUE")) {
      // Idempotent retry: same nonce → already committed. Return 200.
      return res.json({ status: "duplicate_ok" });
    }
    throw e;
  }
  return res.json({ status: "committed" });
});
