# SealedExam Mobile (Android) Architecture — Design Note

**Version:** 0.1
**Status:** Design only. No code shipping in v1.
**Audience:** Engineers planning v1.x mobile work.

This document captures the architectural decisions for an Android native client. It exists now so we don't forget them later. It is explicitly *not* a v1 deliverable. The web PWA covers roughly 90% of the realistic surface area; mobile native ships in v1.x as a stronger-assurance client for at-home delivery of the highest-stakes exams.

We will not ship an iOS client in the same cycle. The Indian higher-ed and certification cohort is overwhelmingly Android. iOS is a Y2 conversation.

---

## 1. Why a native client at all

The web PWA has hard ceilings that matter at the very top of the stakes ladder:

- **No hardware-attested execution environment.** WebAuthn proves the credential is on *some* device; it does not prove the device is unmodified. A native Android client can use Play Integrity API and the StrongBox / TrustedExecutionEnvironment-backed Keystore to prove the device is genuine and unrooted.
- **No hardware-attested camera path.** A web PWA can't distinguish a physical camera from a virtual-camera driver feeding a deepfake. Android's Camera2 with hardware-level attestation can.
- **Weaker kiosk lock.** Browser kiosk mode is best-effort. Android's Device Owner mode / Lock Task Mode gives true app-level lock with OS cooperation.
- **No background-process visibility.** A native client can enumerate running services in a way a browser cannot, surfacing remote-desktop apps and capture drivers before the exam starts.

At-center delivery in a controlled room can mostly work around these gaps with operational controls (the room is the trust boundary). At-home delivery of NEET-class exams cannot.

---

## 2. Distribution model

Two paths, chosen per deployment:

### 2.1 Play Store path

Public app, signed by us, distributed via Play Store. Easiest for the candidate; subject to Play Store review and policy.

Constraints:

- Play Integrity API is the device attestation primitive. We use the `MEETS_DEVICE_INTEGRITY` and `MEETS_BASIC_INTEGRITY` verdicts as gating signals. Higher-assurance deployments may require `MEETS_STRONG_INTEGRITY`.
- The app must work without device-admin / Device Owner privileges that consumers don't grant. Kiosk lock will be Android's Lock Task Mode (single-app pinning) and screen-pinning, which the candidate explicitly enables for the duration of the exam.
- Screen recording detection uses `FLAG_SECURE` on the window, which prevents most screenshot tooling and casting on stock Android.

### 2.2 Enterprise-managed (MDM) path

For corporate aptitude tests or center-based delivery where the institution controls the device: the app is installed via an MDM (Microsoft Intune, Workspace ONE, Scalefusion) with the SealedExam app set as the Device Owner. This unlocks the full kiosk lock surface — no notifications, no status bar, hardware buttons disabled, no other apps installable.

The protocol is the same in both paths; the runtime gets stricter in the MDM path.

---

## 3. Core architectural choices

| Concern                | Choice                                                                  |
|------------------------|-------------------------------------------------------------------------|
| Language               | Kotlin                                                                  |
| UI                     | Jetpack Compose                                                         |
| Crypto                 | libsodium-jni (Lazysodium-Android)                                      |
| Device attestation     | Play Integrity API; Android Keystore with StrongBox where available     |
| Biometric              | CameraX + on-device face embedding (MediaPipe / MLKit Face)             |
| Kiosk                  | Lock Task Mode + screen pinning; Device Owner where MDM-deployed       |
| Storage                | Encrypted SharedPreferences for small state; EncryptedFile for the blob |
| Networking             | OkHttp + Retrofit, with certificate pinning                             |
| Background work        | None during exam; foreground service for proctoring stream              |
| Telemetry              | Same wire schemas as the web client; CBOR over WebSocket                |

We share the protocol types and schema with the rest of the repo by code-generating Kotlin data classes from the same CDDL that produces the TypeScript types in `/shared/protocol/schema.cddl`. The protocol is the contract; the implementations are interchangeable.

---

## 4. Threat model deltas vs. web

The mobile client closes the following gaps from `/docs/THREAT_MODEL.md`:

- **§2.2 (screen recording / screenshots)** — `FLAG_SECURE` blocks most software-level capture and prevents the screen from appearing in screen recordings. Combined with hardware DRM, the threshold for capture exfiltration goes up substantially.
- **§2.4 (remote-desktop / screen-sharing)** — Lock Task Mode prevents app-switching; the foreground exam app cannot be backgrounded without breaking the exam, which is detected and reported.
- **§3.2 (deepfake / virtual camera)** — Camera2 hardware-level attestation lets the runtime verify the camera is physical. We refuse cameras that don't attest.
- **§4.3 (compromised signing keys, etc.)** — Play Integrity raises the bar on what counts as "device" — a rooted or emulator device is rejected.

Vectors that remain unchanged:

- **§1.4 (AB insider)** — same defenses.
- **§1.5 (KC insider)** — same defenses.
- **§3.1 (live proxy who looks like the candidate)** — face match + behavioral, same as web.

---

## 5. Open design questions

- **Do we ship the iOS client at the same time as the Android one?** Cost is roughly 1.5× the Android cost. Cohort served is ~5% of Indian higher-ed candidates. Likely yes for certification deployments (cohort is wealthier), likely deferred for entrance exams.
- **Should the Android client be the *only* high-assurance client, or do we keep a parallel hardened-PWA path?** Open. The PWA path will always exist for the long tail; the question is how much engineering goes into hardening it further once the native client is the high-assurance path.
- **Should the app require a fresh device-attestation token *per question*, or just at unseal?** Fresh-per-question is paranoid but feasible; defer until we see real attestation-revocation incidents.

---

*End of v0.1 design note.*
