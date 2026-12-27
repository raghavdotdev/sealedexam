/**
 * Registration endpoints. Candidate creates a WebAuthn credential client-side
 * and posts the public key + the face embedding hash; the EB issues a
 * SeatTicket signed by EB's long-term key.
 *
 * For dev, we skip the full WebAuthn challenge round-trip; the candidate posts
 * a stand-in public key directly. The protocol still works end-to-end; the
 * client just synthesizes a deterministic dev keypair instead of going through
 * navigator.credentials.create().
 */

import { Router } from "express";
import { z } from "zod";
import {
  initCrypto,
  crypto as cryptoLib,
  type SeatTicket,
} from "@sealedexam/shared";
import { getDb } from "../db.js";
import { loadOrCreateDevKeys } from "../devKeys.js";

const RegisterReq = z.object({
  examId: z.string().min(1),
  candidateId: z.string().min(1),
  seatId: z.string().min(1),
  webauthnPublicKey: z.string().regex(/^[0-9a-f]+$/i),
  faceHash: z.string().regex(/^[0-9a-f]{64}$/i),
});

export const registrationRouter: Router = Router();

registrationRouter.post("/register", async (req, res) => {
  await initCrypto();
  const parsed = RegisterReq.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_request", detail: parsed.error.format() });
  }
  const { examId, candidateId, seatId, webauthnPublicKey, faceHash } = parsed.data;

  const db = getDb();
  const exam = db.prepare("SELECT * FROM exams WHERE exam_id = ?").get(examId);
  if (!exam) {
    return res.status(404).json({ error: "exam_not_found" });
  }

  const devKeys = await loadOrCreateDevKeys();
  const now = new Date();
  const validFrom = now.toISOString();
  const validUntil = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

  // Canonical signing payload (matches what the client will verify).
  const canonical = [
    "sealedexam.seat.v1",
    examId,
    candidateId,
    seatId,
    webauthnPublicKey,
    faceHash,
    validFrom,
    validUntil,
  ].join("\x1f");
  const sigBytes = cryptoLib.sign(
    new TextEncoder().encode(canonical),
    cryptoLib.fromHex(devKeys.eb.privateKey),
  );
  const ebSignature = cryptoLib.toHex(sigBytes);

  try {
    db.prepare(
      `INSERT INTO candidates (candidate_id, exam_id, seat_id, webauthn_public_key,
        face_hash, valid_from, valid_until, eb_signature, registered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      candidateId,
      examId,
      seatId,
      webauthnPublicKey,
      faceHash,
      validFrom,
      validUntil,
      ebSignature,
      now.toISOString(),
    );
  } catch (e) {
    const msg = (e as Error).message;
    if (msg.includes("UNIQUE")) {
      return res.status(409).json({ error: "already_registered" });
    }
    throw e;
  }

  const ticket: SeatTicket = {
    protocolVersion: 0x01,
    candidateId,
    examId,
    seatId,
    webauthnPublicKey,
    faceHash,
    validFrom,
    validUntil,
    ebSignature,
    ebPublicKey: devKeys.eb.publicKey,
  };
  return res.json({ ticket });
});
