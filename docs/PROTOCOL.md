# SealedExam Protocol Specification

**Version:** 0.1 (draft)
**Status:** Living document. Breaking changes permitted until v1.0.
**Audience:** Implementers of SealedExam-compatible servers and clients, security auditors, exam-body integrators.

---

## 1. Overview

SealedExam is a delivery protocol for high-stakes written examinations. The protocol defines how a question paper is sealed by an authoring body, distributed to candidate devices, unsealed at the exam-start moment, written under continuous attestation, submitted, and destroyed.

The protocol's central property: **the plaintext paper never exists outside the sealed client runtime, and the decryption key does not exist anywhere prior to the exam-start moment.** A leak before the bell is cryptographically impossible. A leak during the exam requires defeating the kiosk runtime *and* the live proctoring stream *and* the device attestation, simultaneously, per candidate.

This document specifies the wire-level behavior of conforming implementations. It does not prescribe a UI, a question-bank format, or a scoring engine — those are implementation choices.

---

## 2. Actors

The protocol involves seven actors. A given deployment may co-locate several of them in the same organization, but the protocol assumes they are distinct trust domains and that each is observable independently.

| Actor                    | Role                                                                                                    |
|--------------------------|---------------------------------------------------------------------------------------------------------|
| **Authoring Body (AB)**  | Generates the question paper. Seals it. Owns the long-term signing key for paper authenticity.          |
| **Exam Body (EB)**       | Runs the exam: schedules sessions, registers candidates, manages seats, publishes results.              |
| **Key Custodian (KC)**   | Holds the decryption key in escrow between sealing and the exam-start moment. Releases at T₀.           |
| **Broadcast Operator (BO)** | Publishes the released key over independent channels (push, SMS, log). May be more than one operator.|
| **Public Log (PL)**      | An append-only, signed, publicly auditable Merkle log of every key release event.                       |
| **Candidate Client (CC)**| The SealedExam app instance on the candidate's device. Web PWA in v1.                                   |
| **Proctor (PR)**         | The (possibly automated) reviewer of the live attestation stream.                                       |

The Authoring Body, Key Custodian, and Public Log MUST be operated by mutually distinct organizations in a production deployment. If a single organization controls both AB and KC, the protocol provides no defense against insider leaks at that organization. This is a deployment requirement, not a protocol-level enforcement.

---

## 3. Trust model

The protocol is designed to withstand the following adversaries:

- **Insider at Exam Body** with access to candidate roster, seating, and scheduling.
- **Insider at Authoring Body** with access to the plaintext paper, prior to sealing.
- **Insider at Key Custodian** with access to the decryption key, prior to T₀.
- **Network adversary** observing or modifying traffic between candidate devices and any of EB, KC, BO, PL.
- **Candidate-side adversary**: a candidate trying to (a) view the paper before T₀, (b) exfiltrate the paper during the exam, (c) have a second person write the exam, or (d) repudiate answers after submission.

The protocol does **not** defend against:

- **Three colluding insiders, one at AB and one at KC and one at PL, acting jointly.** That collusion will defeat the protocol. The mitigation is operational: pick three organizations that have no business reason to cooperate, and publish their identities so collusion is visible.
- **A nation-state with custodian access to the candidate's hardware root of trust.** Out of scope for v1. Documented in `/docs/THREAT_MODEL.md`.
- **Coercion of the candidate at the writing location.** Out of scope; address operationally (e.g., remote proctoring requires a private room verified at registration).

---

## 4. Cryptographic primitives

All cryptographic operations MUST use libsodium-equivalent primitives. Implementers SHOULD use `libsodium` directly via official bindings.

| Purpose                                | Primitive                                            |
|----------------------------------------|------------------------------------------------------|
| Paper sealing (symmetric AEAD)         | XChaCha20-Poly1305 (`crypto_aead_xchacha20poly1305_ietf`) |
| Paper key wrapping (long-term storage) | sealed-box (`crypto_box_seal`) under KC's X25519 pubkey   |
| Authoring Body signatures              | Ed25519 (`crypto_sign`)                              |
| Device identity                        | WebAuthn (FIDO2) ES256 or Ed25519 credential        |
| Submission signatures (per-answer)     | Ed25519, key bound to the WebAuthn credential        |
| Transport                              | TLS 1.3, with certificate pinning on the client      |
| Public Log                             | Merkle tree, RFC 6962-style, signed with Ed25519 by the log operator |
| Hashes                                 | BLAKE2b-256 (`crypto_generichash`)                   |

No protocol participant is permitted to use weaker primitives. Implementations MUST refuse to interoperate with peers advertising deprecated suites.

---

## 5. Lifecycle

The protocol defines seven phases, executed in order. Phases 1–3 happen before the exam day. Phase 4 happens at T₀ (the published exam-start moment). Phases 5–7 happen during and after the exam.

### Phase 1 — Registration

For each candidate `c` writing exam `e`:

1. The candidate creates a WebAuthn credential on the device they intend to write on. The public key `PK_c` is registered with the EB.
2. The candidate completes a liveness-checked enrollment: a short video clip producing a face embedding `F_c`. The raw video is not retained; only the embedding and a small set of frames sufficient for human dispute review.
3. The EB issues the candidate a seat ticket `T = {candidate_id, exam_id, seat_id, PK_c, F_c_hash, valid_from, valid_until}` signed by EB.
4. The candidate's device receives `T` and an EB-issued device attestation token. Both are stored locally in the SealedExam client.

Registration is irrevocable per device per exam. A candidate may register from at most one device for a given exam. Re-registration invalidates the prior seat ticket and is logged.

### Phase 2 — Paper sealing

Performed by the Authoring Body, offline or in an air-gapped environment.

1. AB finalizes the paper `P` (any format; binary blob).
2. AB generates a random 256-bit symmetric key `K`.
3. AB computes `C = XChaCha20-Poly1305_seal(K, P, AD = {exam_id, paper_version, sealed_at})`.
4. AB signs the tuple `S = Sign_AB({exam_id, hash(C), hash(P_meta), sealed_at})` with its long-term Ed25519 key.
5. AB transmits `C`, `S`, and the AD to the EB over an authenticated channel.
6. AB transmits `K` to the Key Custodian, encrypted under KC's X25519 public key using `crypto_box_seal`. AB destroys its local copy of `K` after confirmed receipt.

After Phase 2, `K` exists in exactly one place: in escrow at the KC. The plaintext paper `P` exists only at the AB.

### Phase 3 — Distribution

At any point between sealing and T₀ − δ (typically δ = 24h to 7 days):

1. The EB makes `C`, `S`, and the AD available on a content-distribution endpoint.
2. The candidate client periodically polls and downloads `C` opportunistically. The download is large (megabytes to tens of megabytes), is resumable, and is cacheable at any CDN.
3. The client verifies `S` against the AB's published long-term public key. If verification fails, the blob is discarded and the EB is notified.
4. The blob is stored on the candidate device in encrypted-at-rest storage. It is not decryptable: `K` is not on the device.

Distribution may legitimately fail for some candidates (slow networks, late registration). The protocol supports a fallback: at exam-start, the client may pull `C` over a low-latency endpoint synchronously. This is slower at the bell but acceptable for small cohorts.

### Phase 4 — Key release (T₀)

This is the protocol's critical moment. At the published exam-start time T₀:

1. The Key Custodian releases `K` to one or more Broadcast Operators. The release is authenticated by KC's signature and timestamped.
2. Each Broadcast Operator publishes `K` (or a re-wrapped form of `K`; see §5.4.2) on at least two of the following channels:
   - **Channel A: Push** — over the EB's existing mobile push infrastructure (FCM/APNs) addressed to registered devices.
   - **Channel B: SMS** — sent to the candidate's registered phone number. The SMS contains an opaque short token; the client exchanges it for `K`.
   - **Channel C: Public Log** — `K` (encrypted in a deterministic, per-exam, public way; see below) is appended to the Public Log. Any device with network access and the published log URL can fetch and verify.
3. Each Broadcast Operator additionally appends a release record to the Public Log: `{exam_id, released_at, hash(K), KC_signature}`. The Public Log signs and publishes the record. The log is auditable by anyone forever.
4. T₀ is observable. Any human in the world can read the Public Log and see the exact moment the key for an exam was released. If a key appears earlier than the announced T₀, the leak is publicly visible.

#### 5.4.1 Channel independence

Channels A, B, and C MUST be operated such that no single network adversary can suppress all three simultaneously. A deployment SHOULD ensure at least one channel is delivered over a circuit-switched or out-of-band path (typically SMS), so that a coordinated IP-layer attack at the candidate's network cannot prevent key delivery.

#### 5.4.2 Why the public log doesn't leak the paper

Naïvely, publishing `K` would let anyone with `C` (which is on every candidate's device, and on the CDN) decrypt the paper. That is fine if T₀ has already passed — the paper is then public, and the exam is in progress. The constraint is that `K` must not be usable *before* T₀.

The protocol enforces this by:

- The Key Custodian's release timestamp being signed and witnessed by the Public Log.
- The candidate client refusing to decrypt unless a fresh, signed `released_at ≥ T₀` attestation is present.
- The release record on the Public Log being signed by a participant who is contractually and reputationally bound to not pre-sign. KC signing key compromise is the failure mode; the mitigation is documented in §3 (multiple custodians, optional threshold release).

For higher-assurance deployments, `K` can be threshold-shared across multiple Key Custodians (Shamir, t-of-n). v1 ships with single-custodian; threshold custody is a v1.x extension.

### Phase 5 — Attestation and unseal

When the candidate client receives `K`, it does not immediately decrypt. It performs an attestation handshake:

1. The client verifies the released_at timestamp is ≥ T₀ and that the release record is present in the Public Log.
2. The client performs a live face match: it captures a short live-video sample, computes a face embedding, and compares against `F_c` from registration. Below threshold → unseal denied.
3. The client performs a liveness check (passive: micro-motion / depth-from-defocus; or active: prompted blink/head-turn).
4. The client performs a kiosk-environment self-check: screen recording APIs blocked, multi-window detection clean, no unexpected display mirroring, expected resolution.
5. The client signs a `ReadyToUnseal` assertion with its WebAuthn credential and submits to the EB. The EB verifies and replies with an `UnsealAuthorization` signed by EB.
6. Only then does the client decrypt: `P = XChaCha20-Poly1305_open(K, C, AD)`.
7. `P` is held in volatile memory only. The client MUST NOT write `P` to disk in any form, plaintext or otherwise.

If any of steps 1–5 fail, the unseal is aborted and reported. Retries are permitted within a configurable window (default: 10 minutes from T₀).

### Phase 6 — Writing and submission

During the exam:

1. The paper is rendered inside the kiosk runtime. Screenshots, screen recording, and copy-paste are blocked at the OS level where the runtime permits, and at the application level otherwise.
2. The front camera streams a low-bitrate video and audio track to the EB's proctoring endpoint. The stream is end-to-end encrypted between the client and the proctoring service.
3. Behavioral telemetry — keystroke timings, click patterns, focus-window events, network-environment changes — is streamed alongside the video.
4. Each answer is signed by the candidate's WebAuthn credential at the moment of save: `A_i_signed = Sign_PK_c({exam_id, question_id, answer_payload, submitted_at, nonce})`.
5. Signed answers are streamed to the EB continuously, not just at exam-end. The protocol assumes the network may fail mid-exam; the client retains a signed local queue and retries with idempotency tokens.
6. The proctoring service may emit real-time advisories to the client (e.g., "second face detected") but MUST NOT pause or terminate the exam without an EB-authorized override.

### Phase 7 — Teardown

At exam-end time T₁ (or earlier if the candidate submits early):

1. The client uploads any remaining signed answers and waits for an EB acknowledgement.
2. The client zeroes `K` and `P` in memory and overwrites any cached fragments.
3. The client uploads a final attestation: `Sign_PK_c({exam_id, ended_at, answers_committed_hash})`.
4. The client transitions to a locked post-exam state. The candidate cannot re-enter.
5. The EB publishes an exam-end record to the Public Log: `{exam_id, ended_at, num_candidates_completed}`.

After teardown, the paper is no longer secret — `K` is on the Public Log, `C` is on every device — but the candidate's answers, signatures, and proctoring stream are private and retained by the EB under the deployment's data-retention policy.

---

## 6. Public Log

The Public Log is an append-only, signed, publicly auditable record. It is not a blockchain. It is RFC-6962-style Certificate Transparency adapted for exam events.

### 6.1 Operator

The log SHOULD be operated by an entity independent of the AB, EB, and KC. A consortium of independent operators MAY co-operate logs; clients MUST be configured with the public keys of accepted log operators.

### 6.2 Record types

- `PAPER_SEALED`: `{exam_id, hash(C), AB_pubkey, sealed_at, AB_sig}`
- `KEY_RELEASED`: `{exam_id, hash(K), KC_pubkey, released_at, KC_sig}`
- `EXAM_STARTED`: `{exam_id, started_at, EB_sig}`
- `EXAM_ENDED`: `{exam_id, ended_at, num_completed, EB_sig}`
- `INCIDENT`: `{exam_id, incident_type, occurred_at, EB_sig}`

### 6.3 Auditability

Anyone may fetch the full log, recompute the Merkle root, and verify the operator's signature. Anyone may run a witness — an independent observer that monitors a log for forks. Witnesses SHOULD publish their observations publicly.

### 6.4 What the log does and does not prove

The log proves: at time `t`, the operator signed that record `r` existed. It does not prove that `r` is true in the world. It does not prove that the key was *not* leaked outside the log. It establishes an upper bound on when the key first became publicly observable.

---

## 7. Wire formats

All over-the-wire messages are CBOR-encoded (RFC 8949). JSON is permitted for human-facing APIs (admin dashboards, observability endpoints).

A minimal schema sketch — full schemas live in `/shared/protocol/`:

```
SealedPaper:
  exam_id:        string
  paper_version:  uint
  sealed_at:      timestamp
  ciphertext:     bytes         ; AEAD output incl. tag
  nonce:          bytes(24)
  ad:             bytes         ; associated data, deterministic encoding
  ab_signature:   bytes(64)     ; Ed25519 over {exam_id, hash(ct), hash(ad), sealed_at}

SeatTicket:
  candidate_id:   string
  exam_id:        string
  seat_id:        string
  pk_webauthn:    bytes
  face_hash:      bytes(32)
  valid_from:     timestamp
  valid_until:    timestamp
  eb_signature:   bytes(64)

KeyRelease:
  exam_id:        string
  released_at:    timestamp
  k_envelope:     bytes         ; sealed under deployment's release envelope key
  kc_signature:   bytes(64)
  log_proof:      MerkleInclusionProof

SignedAnswer:
  exam_id:        string
  question_id:    string
  payload:        bytes         ; opaque to protocol; format defined by paper
  submitted_at:   timestamp
  nonce:          bytes(16)
  candidate_sig:  bytes         ; WebAuthn assertion over the above
```

Field encodings, canonicalization rules, and full schema definitions are normative and live in `/shared/protocol/schema.cddl`.

---

## 8. Conformance

A conforming server MUST:

- Implement the EB role for at least one exam and accept registrations, distribute sealed papers, accept signed answers, and write to the Public Log.
- Verify all AB and KC signatures using only configured trust anchors.
- Refuse to accept a `SignedAnswer` whose `submitted_at` is outside the exam window or whose signature does not verify against the registered `pk_webauthn`.

A conforming client MUST:

- Refuse to decrypt the sealed paper without a valid `KeyRelease` and a verified Public Log inclusion proof.
- Refuse to decrypt without a passed liveness check and a face-match score above the configured threshold.
- Never write the decrypted paper to persistent storage.
- Sign every answer with the registered WebAuthn credential.
- Zero `K` and `P` from memory at teardown.

A conforming Public Log operator MUST:

- Sign every record with its published key.
- Maintain monotonic append-only semantics.
- Publish inclusion proofs to any requester.
- Publish a consistent-history witness endpoint that an external auditor can verify.

A conforming deployment SHOULD:

- Use distinct organizations for AB, KC, and PL operators.
- Publish the identities of the operators.
- Allow third-party witnesses on the Public Log.
- Make `C` available at multiple CDN endpoints to harden against network suppression.

---

## 9. Versioning

This document is version 0.1. Versions before 1.0 may make breaking changes; clients and servers MUST advertise a protocol version in every handshake and refuse to interoperate across incompatible versions.

The protocol version is a single integer in the wire encoding. The current version is `0x01`.

---

## 10. Open questions (do not block implementation)

These are noted for follow-up but do not block the v0.1 reference implementation:

1. **Threshold key custody.** v1 ships single-custodian. The wire format for t-of-n release is reserved.
2. **Offline candidates.** The v1 model assumes network at T₀ ± 30 minutes. A pure-offline center variant is documented in `/docs/THREAT_MODEL.md` but not specified here.
3. **Live human proctor handoff.** The protocol allows AI-only proctoring or human review; the handoff API is left to the deployment.
4. **Diaspora candidates writing across time zones for the same exam.** The protocol supports staggered T₀ values per region; the AB MAY seal multiple equivalent papers or a single paper for multiple T₀ broadcasts. Operational guidance only.

---

*End of v0.1 draft. Comments and issues at the project repository.*
