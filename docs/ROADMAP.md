# SealedExam Roadmap

**Version:** 0.1
**Owner:** Founding team
**Cadence:** Reviewed monthly; rewritten quarterly.

This document is the engineering and product roadmap. Adoption milestones (which customers, what cycle) live in `/docs/ADOPTION.md` and run alongside this.

The single hard requirement that anchors everything: **at week 12 we run a real end-to-end exam with 100 candidates on commodity laptops.** That bar is non-negotiable. Every quarter is judged against it.

---

## 0–90 days (Q1)

The "make the protocol real" quarter.

### Engineering

| Week    | Milestone                                                                                          |
|---------|----------------------------------------------------------------------------------------------------|
| 1       | Foundation docs published (README, PROTOCOL, THREAT_MODEL, ADOPTION, ROADMAP). ✅ in progress.       |
| 2       | Monorepo scaffolded. `/shared` exports protocol types and libsodium wrappers. Typecheck passes.    |
| 3       | `/server` boots. Registration endpoint accepts WebAuthn credentials and writes to SQLite.         |
| 4       | Sealing pipeline: `/scripts/seal-paper.ts` produces a valid `SealedPaper` from a JSON paper file.  |
| 5       | `/server` exposes blob distribution endpoint. `/client-web` PWA shell loads, registers, downloads. |
| 6       | Key Custodian service (separate process) holds K, releases on `release` call, signs the release.   |
| 7       | Public Log: minimal RFC-6962-style append-only Merkle log, signed, with inclusion proofs.          |
| 8       | Unseal handshake end-to-end on one device: download → KC release → log verify → decrypt → render.  |
| 9       | Live face match (MediaPipe in-browser). Liveness prompt (blink/turn). Enrollment + verify.         |
| 10      | Kiosk runtime: fullscreen lock, focus monitoring, screenshot/copy-paste blocking, telemetry stream.|
| 11      | Continuous answer submission with WebAuthn signing. End-of-exam teardown wipes K and P.            |
| 12      | **100-candidate live exam.** Pilot partner (Tier 1 university). Post-mortem within one week.       |

### Hiring

Two engineers by week 4 (one full-stack/TS, one security/crypto). One ops/customer-facing by week 8. Total team at end of Q1: 4 + founder(s).

### External

- Public GitHub repo, with the foundation docs, by week 2.
- First conference/blog submission by week 6 (a writeup of the protocol).
- One Tier 1 BD conversation closed to signed pilot by week 8.
- The week-12 exam writeup published by end of Q1.

### Exit criteria for Q1

- The 100-candidate exam happened, was clean, and we have a publishable post-mortem.
- The signed pilot partner is willing to renew for their next cycle.
- The repo has at least one external contributor (security researcher or implementer) with merged PRs.

---

## Q2 (months 4–6)

The "harden and scale" quarter.

### Engineering

- Postgres backend (replace SQLite for prod). Migration scripts. Replication.
- Horizontal scaling for the attestation service. Load tested to 10K simultaneous unseals in a 60-second window.
- Threshold key custody (Shamir t-of-n). v1.1 of the protocol spec ships with it.
- Behavioral biometrics: keystroke timing model trained on enrollment, drift-flagging during the exam.
- Proctoring backend: scaled video ingestion, AI flagging (second face, off-screen gaze, multi-device), human-reviewer dashboard.
- Independent witness service for the Public Log: a separate process, separate operator, separate signing key, that observes the log and publishes consistency proofs.
- Security audit by a reputable third party. Findings published.

### Customer

- One paid Tier 1 deployment delivered cleanly.
- Two more Tier 1 conversations in pipeline; one signed.
- First Tier 2 (certification body) conversation opened.
- Public Log running on at least two independent operators.

### Exit criteria for Q2

- A 5,000-candidate exam delivered in production.
- Security audit complete, findings remediated.
- Protocol spec at v1.0 (no further breaking changes without a deprecation cycle).

---

## Q3–Q4 (months 7–12)

The "second customer, second category, second category of operator" quarters.

### Engineering

- Mobile client architecture finalized; native Android client begins (see `/docs/MOBILE.md`). Target: v1.x ships Android beta before end of year.
- Offline-center variant of the protocol specified and reference-implemented (cached blob, courier-delivered key, local witness).
- Question-bank ingestion: documented format + reference converters from common legacy formats.
- A real LLM-resistance pass on the proctoring telemetry: open-source detection signals for off-screen LLM use.
- Multi-region deployment story for diaspora cohorts.

### Customer

- A Tier 2 certification body deployed in production.
- A Tier 3 (corporate aptitude) partner conversation opened. Goal: a partnership, not a competitive head-on, with one of TCS iON / Mettl / similar.
- First conference talk delivered.
- First independent research/audit paper from the security community citing the protocol.

### Exit criteria for end of Y1

- Three or more live customers across at least two of the three private tiers.
- 20,000+ candidates have written a SealedExam-delivered exam.
- Zero confirmed paper-leak incidents on any deployment.
- v1.0 of the protocol stable; v1.1 (threshold custody, mobile) tagged.
- The team is at 8–12 people, all in one room or one timezone.

---

## Beyond Y1 — placeholder

Roughly in this order, none committed:

- Native iOS client (smaller % of Indian higher-ed candidates but matters for certifications and diaspora).
- Hardware-attested mobile pathway (Play Integrity, App Attest) for at-home delivery of the highest-stakes exams.
- First government conversation, only if invited and only if a strong private case study supports the conversation.
- A consortium-governed protocol body (think IETF working group analog) so the spec is not solely steered by us.

---

## What we will not put on this roadmap

To keep the roadmap useful, the following are explicitly excluded:

- A pivot to a B2C "test prep" product.
- Building an LMS or course delivery platform.
- A blockchain anything.
- An Aadhaar integration.
- A custom question authoring tool with a visual editor.
- A custom proctoring camera or hardware product.
- Anything sold primarily to a government tender process before Y2.

---

## Tracking and reporting

- A public CHANGELOG at the repo root tracks shipped protocol versions and reference implementation releases.
- A monthly engineering update posted to the project website summarizes progress against this roadmap.
- A quarterly post-mortem of *misses* against this roadmap. We name them and learn from them.

---

*End of v0.1.*
