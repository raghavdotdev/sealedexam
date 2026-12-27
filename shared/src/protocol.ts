/**
 * SealedExam protocol — TypeScript types.
 *
 * These types are the in-memory representation of the wire schemas defined in
 * /docs/PROTOCOL.md §7. The canonical wire encoding is CBOR; this file does
 * not concern itself with encoding, only with shape.
 *
 * Every field in every type maps 1:1 to a field in the spec. If you add a
 * field here, add it to PROTOCOL.md §7 in the same PR.
 */

/** Protocol wire version. Bumped on any breaking change before v1.0. */
export const PROTOCOL_VERSION = 0x01 as const;

/** ISO-8601 timestamp string in UTC. Always normalized via toISOString(). */
export type Timestamp = string;

/** Hex-encoded bytes. We use hex in TS land for ergonomics; CBOR encodes raw. */
export type HexBytes = string;

// --------------------------------------------------------------------------
// Identifiers
// --------------------------------------------------------------------------

export type ExamId = string;
export type CandidateId = string;
export type SeatId = string;
export type QuestionId = string;

// --------------------------------------------------------------------------
// Phase 2 — Paper sealing
// --------------------------------------------------------------------------

/**
 * The output of the Authoring Body's sealing pipeline. Distributed to
 * candidate devices in Phase 3. Useless without the decryption key K.
 *
 * See PROTOCOL.md §5.2 and §7.
 */
export interface SealedPaper {
  protocolVersion: typeof PROTOCOL_VERSION;
  examId: ExamId;
  paperVersion: number;
  sealedAt: Timestamp;
  /** XChaCha20-Poly1305 ciphertext (includes Poly1305 tag). */
  ciphertext: HexBytes;
  /** 24-byte XChaCha20 nonce. */
  nonce: HexBytes;
  /** Associated data, deterministically encoded. Included in AEAD verification. */
  ad: HexBytes;
  /** Ed25519 signature by the Authoring Body over hash(ciphertext, ad, sealedAt, examId). */
  abSignature: HexBytes;
  /** AB's Ed25519 public key (identifier; verified against pinned trust anchor). */
  abPublicKey: HexBytes;
}

// --------------------------------------------------------------------------
// Phase 1 — Registration
// --------------------------------------------------------------------------

/**
 * Issued by the Exam Body at registration. Carried by the candidate client
 * to every later interaction. See PROTOCOL.md §5.1.
 */
export interface SeatTicket {
  protocolVersion: typeof PROTOCOL_VERSION;
  candidateId: CandidateId;
  examId: ExamId;
  seatId: SeatId;
  /** WebAuthn credential public key (COSE-encoded, hex-wrapped here). */
  webauthnPublicKey: HexBytes;
  /** BLAKE2b-256 hash of the enrollment face embedding. */
  faceHash: HexBytes;
  validFrom: Timestamp;
  validUntil: Timestamp;
  /** Ed25519 signature by the Exam Body. */
  ebSignature: HexBytes;
  /** EB's Ed25519 public key. */
  ebPublicKey: HexBytes;
}

// --------------------------------------------------------------------------
// Phase 4 — Key release
// --------------------------------------------------------------------------

/**
 * Published by a Broadcast Operator at T0. The client must observe a
 * KeyRelease with a fresh Public Log inclusion proof before attempting
 * to decrypt the sealed paper.
 *
 * See PROTOCOL.md §5.4 and §6.
 */
export interface KeyRelease {
  protocolVersion: typeof PROTOCOL_VERSION;
  examId: ExamId;
  releasedAt: Timestamp;
  /**
   * The decryption key K, wrapped in a per-exam release envelope.
   * In v1 this is K itself (raw); v1.x will wrap K under a deployment
   * envelope key to support threshold release.
   */
  keyEnvelope: HexBytes;
  /** Ed25519 signature by the Key Custodian. */
  kcSignature: HexBytes;
  /** KC's Ed25519 public key. */
  kcPublicKey: HexBytes;
  /** Inclusion proof for this release record in the Public Log. */
  logProof: MerkleInclusionProof;
}

// --------------------------------------------------------------------------
// Phase 6 — Submission
// --------------------------------------------------------------------------

/**
 * One signed answer. Streamed continuously during the exam. The signature is
 * a WebAuthn assertion over the canonical encoding of all preceding fields.
 *
 * See PROTOCOL.md §5.6 and §7.
 */
export interface SignedAnswer {
  protocolVersion: typeof PROTOCOL_VERSION;
  examId: ExamId;
  candidateId: CandidateId;
  questionId: QuestionId;
  /** Opaque to the protocol. The paper format defines the encoding. */
  payload: HexBytes;
  submittedAt: Timestamp;
  /** 16-byte random nonce to prevent replay across answers. */
  nonce: HexBytes;
  /** WebAuthn assertion bytes. */
  candidateSignature: HexBytes;
}

// --------------------------------------------------------------------------
// Public Log
// --------------------------------------------------------------------------

export type LogRecordType =
  | "PAPER_SEALED"
  | "KEY_RELEASED"
  | "EXAM_STARTED"
  | "EXAM_ENDED"
  | "INCIDENT";

export interface LogRecord {
  type: LogRecordType;
  examId: ExamId;
  /** Canonical payload bytes for this record type. */
  payload: HexBytes;
  /** ISO-8601 timestamp at which the log operator signed this record. */
  recordedAt: Timestamp;
  /** Append-only sequence number within the log. */
  sequence: number;
  /** Ed25519 signature by the log operator. */
  operatorSignature: HexBytes;
}

export interface MerkleInclusionProof {
  /** Index of the leaf in the log. */
  leafIndex: number;
  /** Tree size at the time the proof was generated. */
  treeSize: number;
  /** Sibling hashes from leaf to root, hex-encoded. */
  path: HexBytes[];
  /** Signed tree head: operator-signed root + tree size at proof time. */
  signedTreeHead: SignedTreeHead;
}

export interface SignedTreeHead {
  treeSize: number;
  rootHash: HexBytes;
  signedAt: Timestamp;
  operatorSignature: HexBytes;
  operatorPublicKey: HexBytes;
}

// --------------------------------------------------------------------------
// Attestation handshake
// --------------------------------------------------------------------------

export interface ReadyToUnseal {
  protocolVersion: typeof PROTOCOL_VERSION;
  examId: ExamId;
  candidateId: CandidateId;
  /** BLAKE2b-256 over the canonical encoding of the just-observed KeyRelease. */
  observedKeyReleaseHash: HexBytes;
  /** Float in [0, 1]. Higher = better match. Threshold is deployment-configured. */
  faceMatchScore: number;
  /** Boolean: did the active liveness check pass on the most recent attempt. */
  livenessPassed: boolean;
  /** Self-reported environment hash; the EB cross-checks against expected. */
  environmentDigest: HexBytes;
  signedAt: Timestamp;
  /** WebAuthn assertion over all preceding fields. */
  candidateSignature: HexBytes;
}

export interface UnsealAuthorization {
  protocolVersion: typeof PROTOCOL_VERSION;
  examId: ExamId;
  candidateId: CandidateId;
  authorizedAt: Timestamp;
  /** Ed25519 signature by the Exam Body authorizing this client to unseal. */
  ebSignature: HexBytes;
  ebPublicKey: HexBytes;
}

// --------------------------------------------------------------------------
// Errors / negative results
// --------------------------------------------------------------------------

export type UnsealRejectionReason =
  | "BEFORE_T0"
  | "LOG_PROOF_INVALID"
  | "KC_SIGNATURE_INVALID"
  | "FACE_MATCH_BELOW_THRESHOLD"
  | "LIVENESS_FAILED"
  | "ENVIRONMENT_UNSAFE"
  | "SEAT_TICKET_EXPIRED"
  | "DEVICE_UNRECOGNIZED";

export interface UnsealRejection {
  reason: UnsealRejectionReason;
  detail?: string;
  rejectedAt: Timestamp;
}
