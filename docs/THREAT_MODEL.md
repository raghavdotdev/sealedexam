# SealedExam Threat Model

**Version:** 0.1 (draft, tracks PROTOCOL.md v0.1)
**Audience:** Security reviewers, exam-body integrators, anyone proposing a change to the protocol.

This document enumerates every leak, cheat, and disruption vector we know about for a high-stakes written exam, and states what the SealedExam protocol does (or explicitly does not do) about each. It is the document we expect to be the most actively contested, edited, and added to. If you find a vector that is not in this document, file an issue.

We group vectors into five families:

1. Pre-exam paper leaks (the dominant failure mode in India today)
2. Candidate-side cheating during the exam
3. Identity substitution (proxy candidates)
4. Infrastructure attacks on the protocol itself
5. Post-exam manipulation

---

## 1. Pre-exam paper leaks

These are the failures that motivate the entire project. Every public scandal in the last five years lives here.

### 1.1 Insider at the printing press

*Vector.* Today, an insider at the contracted printing press photographs or copies a paper between the press and the sealed dispatch envelope.

*Defense.* The protocol eliminates the printing press from the chain. There is no press. The paper exists as a single encrypted blob authored at the Authoring Body and transmitted directly to the Exam Body's distribution endpoint.

*Residual risk.* Zero in the SealedExam path. A deployment that *also* prints a backup paper copy (some boards insist on this for "contingency") reintroduces this vector for that backup. Do not print backup copies; the digital-only path is the value.

### 1.2 Insider at the regional custodian / treasury / police station

*Vector.* Sealed envelopes are stored in regional treasuries or police lockups for days before the exam. An insider opens the envelope, photographs the paper, reseals.

*Defense.* No physical envelope exists. No treasury custody.

*Residual risk.* Zero.

### 1.3 Center superintendent leak

*Vector.* The center superintendent receives the sealed envelope, opens it minutes before the exam, and an accomplice photographs and transmits a few questions to a coaching network that solves and broadcasts back in real time.

*Defense.* No envelope. The paper is decrypted only inside the candidate's sealed runtime, and only after T₀, and only after a passed liveness check.

*Residual risk.* A candidate-side leak during the exam (see §2) is functionally similar in effect but operates on a per-candidate basis, not a per-center basis. The blast radius shrinks from "every candidate in this center" to "this one candidate, who is being recorded."

### 1.4 Insider at the Authoring Body, pre-sealing

*Vector.* Someone at the AB has the plaintext paper before it is sealed and exfiltrates it.

*Defense.* Out of cryptographic scope. The AB *is* the authoring body — it has the paper by definition. Defenses are operational: small author teams, air-gapped authoring environments, paper-final-review on offline laptops, post-authoring NDA + tort liability, randomized author assignment so no single author knows the final paper composition until shortly before sealing.

*Residual risk.* This is the dominant pre-T₀ risk in the SealedExam model. It is also the smallest realistic attack surface in the entire system — the AB team can be 5–10 people in a single room, vs. the lakhs of humans in the existing chain. Make the AB role small, accountable, and observable.

### 1.5 Insider at the Key Custodian, pre-T₀

*Vector.* The KC has the decryption key in escrow. An insider releases it early to a third party.

*Defense.* The Public Log makes the release timestamp publicly observable. A pre-T₀ release leaves a signed, timestamped, replicated record on a log operated by a third party. Detection is immediate; attribution is to the KC's signing key.

The protocol additionally permits threshold key custody (Shamir t-of-n across multiple KCs) for higher-assurance deployments. v1 ships single-custodian; v1.x ships threshold.

*Residual risk.* Single-custodian deployments are vulnerable to a KC insider who releases the key out-of-band (not through the Public Log) to a small accomplice network. The accomplice can decrypt the blob but cannot enter the sealed runtime (no device match, no live face match) — so they can leak the *questions* but cannot use them to write the exam themselves. The mitigation against question leaks is operational: pick a KC organization that has no business reason to leak and significant reputational consequences if caught. Threshold custody closes this gap properly.

### 1.6 Compromise of the sealed blob CDN

*Vector.* An adversary breaches the CDN serving the encrypted blob `C`.

*Defense.* `C` is already public — every candidate has a copy. Compromising the CDN gives the adversary `C`, which is useless without `K`. The AB's signature on `C` prevents tampering: a modified blob fails AB signature verification at the client and is refused.

*Residual risk.* A CDN compromise that *suppresses* the blob (DoS) is real; see §4.2.

### 1.7 Side-channel from the AB's authoring environment

*Vector.* The AB authors the paper on networked machines. Spyware on those machines exfiltrates the paper.

*Defense.* Out of protocol scope. Documented as a deployment requirement: authoring environment must be air-gapped or in a hardware-attested clean room.

*Residual risk.* This collapses to §1.4 — a sufficiently determined insider with sufficient access. The protocol cannot fix bad AB hygiene.

---

## 2. Candidate-side cheating during the exam

### 2.1 Phone-on-phone (second device pointed at the screen)

*Vector.* Candidate places a second phone next to the laptop, streams the screen to a solver.

*Defense.* Front camera streams to the proctoring service. AI flags second devices in the camera's field of view. Behavioral telemetry flags long gaze off-screen. A second phone behind the laptop is visible in any room with reasonable lighting.

*Residual risk.* A second device placed *outside* the camera's field of view can still capture the screen via an over-the-shoulder accomplice or via a wall-mounted camera. Mitigation is environmental: room scans at start of exam (mandatory 360° camera sweep), random mid-exam room re-scans, and require the candidate's face to remain within the camera frame the entire time. Habitual off-camera intervals trigger review.

### 2.2 Screen recording / screenshots

*Vector.* Capture the paper to a file and share.

*Defense.* The PWA runtime requests fullscreen + pointer lock + screen-capture blocking via the browser's screen-capture APIs. On Chromium-derived browsers (Edge, Chrome), the candidate runtime can also detect when DRM-protected media is being recorded and refuse to render. On Firefox/Safari, capture detection is weaker; we degrade to camera-side detection (a recording overlay is often visible to the front camera).

The kiosk client polls every few hundred milliseconds for: focus loss, window manager events (alt-tab, cmd-tab), multi-display configuration changes, mirroring activation. Any of these triggers an incident and is reported.

*Residual risk.* A candidate with a hardware HDMI capture device sitting on a downstream display will defeat all software-level mitigations. This is real and not fully addressable in software. Defense is environmental (the proctoring stream shows the room) and statistical (a candidate who finishes in 12 minutes when the median is 100 is flagged for human review).

### 2.3 Copy-paste exfiltration

*Vector.* Copy the question text and paste into a chat window.

*Defense.* The kiosk runtime intercepts clipboard reads and disables them inside the exam surface. There is no other window open to paste *into* under kiosk lock.

*Residual risk.* On platforms where the browser cannot enforce hard kiosk lock (Safari on macOS without an installed MDM profile), a determined candidate can break out. Workaround: those candidates write from a center where the OS profile is controlled, or are denied seats. We make this an explicit deployment policy in `/docs/ADOPTION.md`.

### 2.4 Remote-desktop / screen-sharing to an accomplice

*Vector.* Candidate runs TeamViewer / AnyDesk / Zoom screen-share to a remote solver.

*Defense.* Kiosk runtime suspends background processes where it can, detects running RDP-class processes by pattern, and refuses to start the exam if any are detected. On unmanaged consumer devices this detection is incomplete.

*Residual risk.* Real and significant for any open-internet at-home deployment. The honest answer: for very high-stakes exams (NEET-level), at-home delivery is not safe yet. The protocol still cleanly supports center-based delivery (the room is the trust boundary), and it is a strict improvement over the printed-paper model even there.

### 2.5 LLM-powered solver running locally

*Vector.* Candidate runs a local LLM in the background that solves visible questions via a hidden side-channel (Bluetooth keyboard input, etc.).

*Defense.* The kiosk runtime cannot prevent a local model running on a separate device. Mitigations are statistical (response-time and behavioral analysis) and exam-design (questions that resist current LLM capability — image reasoning, novel diagrams, multi-step calculations on supplied data).

*Residual risk.* This is a moving target. The honest answer is that no exam delivery protocol fixes "the questions are LLM-solvable"; that's a question-authoring problem.

### 2.6 Pre-exam paper review

*Vector.* The candidate has obtained the encrypted blob `C` days early and asks "can I see questions early?"

*Defense.* `C` is XChaCha20-Poly1305 ciphertext. Without `K`, it is a pseudo-random byte string. The candidate cannot see questions early. This is the point of the design.

*Residual risk.* Zero, assuming the cipher is sound and `K` is not leaked. If `K` is leaked early, this vector becomes §1.5.

---

## 3. Identity substitution (proxy candidates)

### 3.1 Live proxy at the registered device

*Vector.* The registered candidate completes registration and the liveness enrollment. A skilled proxy then sits at the device and writes the exam.

*Defense.* The unseal handshake requires a live face match against the enrollment embedding. A different person fails the match. The match continues passively throughout the exam — drift detection on the face embedding flags an in-exam swap.

*Residual risk.* Identical twins, or candidate–proxy pairs with very high facial similarity, can defeat face matching. Mitigation is a backup biometric (typing-pattern enrollment) or a one-time human review for flagged matches. Production deployments SHOULD require both face + behavioral.

### 3.2 Pre-rendered face video / deepfake

*Vector.* Candidate streams a pre-recorded or deepfaked face into the camera using a virtual-camera driver.

*Defense.* Liveness check on enrollment (active prompts: blink, look-left, look-right with random ordering) and during the unseal handshake. Virtual-camera drivers are detected by enumerating media devices; the runtime refuses any non-physical camera. Most deployments will additionally require the device to expose a hardware-attested camera path (Android Camera2 / WebAuthn-attested camera).

*Residual risk.* Hardware-modified devices that present a deepfake-fed camera as a real camera defeat the runtime check. Mitigation: at-center delivery with a known camera, or a hardware-attested mobile client (deferred to v1.x).

### 3.3 Device-handoff after attestation

*Vector.* Candidate attests successfully, then physically hands the laptop to the proxy.

*Defense.* Continuous face match throughout the exam. The face embedding is recomputed every N seconds; a drift beyond threshold triggers an incident and pauses the exam pending human review.

*Residual risk.* The proxy looks sufficiently similar to defeat the threshold. Same mitigation as §3.1.

---

## 4. Infrastructure attacks on the protocol

### 4.1 Suppression of all three broadcast channels

*Vector.* Network adversary blocks push, SMS, and the Public Log endpoint at T₀ for some subset of candidates, preventing them from writing.

*Defense.* The three channels are designed to be independent. Push and SMS use different carriers; the Public Log is fetched over standard HTTPS from multiple mirrors. A coordinated suppression of all three requires control over IP routing, the cellular carrier, *and* every mirror of the log.

*Residual risk.* A nation-state at a national-firewall layer can do this. Mitigation: a published list of T₀ values, in-person fallback at registered centers, EB-side ability to extend the exam window for affected candidates with full audit.

### 4.2 CDN suppression of the sealed blob

*Vector.* Adversary prevents some candidates from downloading `C` before T₀.

*Defense.* Multiple CDN mirrors. Resumable, idempotent downloads. The protocol allows late download at T₀ (slower but supported). EB-side dashboards show download status per candidate days in advance and notify candidates with incomplete downloads.

*Residual risk.* Same as §4.1 at the network-suppression layer.

### 4.3 Compromise of the Authoring Body signing key

*Vector.* AB's long-term Ed25519 signing key is stolen. Adversary signs a malicious blob.

*Defense.* AB signing key lives in an HSM (deployment requirement). Public key is pinned in clients and rotated on a published schedule. Compromise is detected when a candidate client receives two different blobs both validly signed for the same exam ID — clients report this and EB investigates.

*Residual risk.* A silent compromise that only signs one blob per exam (the malicious one, before the real one) is undetectable from the client alone. Mitigation: AB publishes an out-of-band attestation of the blob hash via the Public Log at sealing time; clients verify the blob hash matches the Public Log record.

### 4.4 Compromise of the Public Log operator

*Vector.* Log operator's signing key is stolen, or operator goes rogue and forks the log.

*Defense.* Independent witnesses observe the log and publish their observations. A fork is detectable because witnesses disagree. Clients SHOULD be configured with multiple acceptable log operators and require records to appear in at least t-of-n logs.

*Residual risk.* A single-log deployment with a compromised operator is undefended. Don't deploy with a single log. The protocol allows multiple in v0.1.

### 4.5 DoS against the EB at T₀

*Vector.* All candidates hit the EB attestation endpoint at the same second. Service tips over.

*Defense.* This is a load problem, not a security problem. Handled at the implementation layer: the EB's attestation service is horizontally scaled, the unseal handshake is short, and the client retries with exponential backoff. The protocol budget is a 60-second unseal window per candidate; deployments size capacity for the registered cohort.

*Residual risk.* A DDoS from outside the cohort can degrade legitimate traffic. Standard DDoS mitigations apply (Cloudflare / Anycast).

### 4.6 Race between key release and client clock

*Vector.* Client clock is wrong; client decrypts before T₀ (impossible without `K`, but accepts a stale `K`).

*Defense.* Released-at timestamp is signed by KC, and inclusion in the Public Log requires a fresh Merkle proof. Client refuses unseal unless inclusion proof is recent (within minutes). Clock skew on the candidate device is bounded by the freshness check.

*Residual risk.* Zero with the freshness check.

---

## 5. Post-exam manipulation

### 5.1 Server-side answer tampering

*Vector.* Insider at EB modifies a candidate's stored answers after submission.

*Defense.* Every answer is signed by the candidate's WebAuthn credential at submission. Tampering invalidates the signature. The EB retains the signed payload, not just the answer text. Any later audit recomputes signatures.

*Residual risk.* The EB can refuse to *acknowledge* a submitted answer (denial), in which case the client retries. If the EB never acknowledges, the client retains the signed local queue, which is admissible evidence in dispute review.

### 5.2 Candidate repudiation of submitted answers

*Vector.* Candidate claims "I never submitted that answer."

*Defense.* The WebAuthn signature proves the answer was signed by the registered credential, which is bound to the registered device.

*Residual risk.* "Someone used my device" — defended by the live face match throughout the exam.

### 5.3 Loss of the proctoring stream

*Vector.* Proctoring video is lost or corrupted, and a later dispute cannot be adjudicated.

*Defense.* Proctoring stream is stored redundantly. The EB MUST retain enough stream and behavioral telemetry to reconstruct any flagged interval. Retention period is a deployment policy.

*Residual risk.* Storage policy is operational, not protocol-enforced.

---

## 6. Out of scope (stated plainly)

The following are real concerns and the protocol does not address them:

- **Coercion at the writing site.** A candidate forced to share their screen at gunpoint defeats the protocol. Address operationally.
- **Hardware root-of-trust compromise.** A nation-state with custody of the candidate's hardware can defeat any software stack. We do not pretend otherwise.
- **Three-way insider collusion** across AB + KC + PL. Pick organizations with no business reason to cooperate. The protocol gives you visibility; it does not give you sovereign trust.
- **Question design that current LLMs can solve trivially.** A delivery protocol does not fix bad question design.
- **Accessibility tradeoffs.** Some accessibility accommodations (screen readers, magnification) reduce the kiosk runtime's ability to suppress exfiltration. Documented case-by-case in deployment guidance.

---

## 7. How this document changes

This document is a living artifact. Adding a new vector requires:

1. A clear description of the vector under the right family heading.
2. A statement of the protocol's current defense, or an explicit "out of scope / operational only."
3. A statement of residual risk, including realistic actors who could exploit it.

Vectors that the protocol cannot address are listed here anyway. We do not hide them.

---

*End of v0.1 draft.*
