# SealedExam

**An open-source protocol for tamper-proof exam delivery.**

SealedExam is a reference protocol and implementation that lets any exam body deliver a high-stakes written exam to thousands of candidates simultaneously, without ever printing a paper, without ever putting an unencrypted question paper in the hands of a human custodian, and without depending on the integrity of a centralized authority.

It exists because the existing exam supply chain in India — and in most of the world — is structurally indefensible. NEET-UG 2024, UGC-NET 2024, BPSC, RPSC, RRB: every cycle, the same failure mode. Papers are printed centrally, trucked to regional custodians, handed to center superintendents, and finally distributed to candidates. Every node is a leak vector, every node is staffed by humans, and every leak destroys a year of millions of lives.

We are not asking the government to fix this. We are building the thing that makes the old system obsolete.

---

## What this repo is

A single monorepo containing:

- A **formal protocol specification** (`/docs/PROTOCOL.md`) describing how an exam is sealed, distributed, unsealed at the bell, proctored, submitted, and disposed of.
- A **threat model** (`/docs/THREAT_MODEL.md`) enumerating every leak and cheat vector we know about, and how the protocol addresses each one.
- A **reference implementation** (`/server`, `/client-web`, `/shared`) — a working server and browser-based exam client that together can run a real exam end-to-end on commodity laptops.
- A **go-to-market plan** (`/docs/ADOPTION.md`) for getting this into the hands of private universities, certification bodies, and corporate aptitude testing programs first, before approaching government boards.

The protocol and the implementation are released under the MIT License. There is no proprietary core. Anyone — universities, certification bodies, EdTech vendors, even competing implementations — can use, fork, audit, and deploy the protocol.

---

## The model in one paragraph

Days before exam day, every registered candidate's device silently downloads a large encrypted blob — the paper. The blob is useless without a decryption key, and the key does not exist on any device anywhere. At the exact moment the exam begins, the key is broadcast over several independent channels simultaneously: a push notification, an SMS, and a public append-only signed timestamp log that anyone in the world can audit. The key only unlocks the paper inside the SealedExam client, on the specific device that registered for that seat, after a live biometric match against the baseline captured at registration. The client runs kiosk-locked: no screenshots, no screen recording, no copy-paste, no app switching. While the candidate writes, the front camera streams to the proctoring service; AI flags second faces, off-screen gaze, and phone-on-phone setups. Answers are streamed to the server, signed by the device key, encrypted in transit. When the exam ends, the paper and the key are destroyed on-device. The paper has never existed as plain text outside the sealed environment, ever.

The supply chain is gone. The leak vector is gone.

---

## Who this is for

**Primary v1 users — private market.** We are not pitching the government as the first customer. Private adopters are faster, hungrier for a clean reputational signal, and have no political conflict of interest. The first conversations to have are with:

- Private universities running their own entrance and end-semester exams (Ashoka, Krea, FLAME, Plaksha, BITS, the IITs' independent assessments).
- Professional certification bodies (CFA-India proxies, ACCA partners, GATE coaching internals, NSE Academy).
- Corporate aptitude programs running at national scale (TCS NQT, Infosys InfyTQ, Accenture, Wipro Elite).

These bodies care about reputation, they pay for reliability, and a single clean deployment with one of them is worth more than five years of government lobbying.

**Secondary, later — government boards.** Once the protocol has been proven on real high-stakes exams at scale, NTA, the state PSCs, the railway recruitment boards, and the staff selection commissions have no excuse left for not adopting it. We will not chase them. They will come.

---

## What's in the repo

```
sealedexam/
├── docs/
│   ├── README.md          ← you are here
│   ├── PROTOCOL.md        formal spec of the delivery protocol
│   ├── THREAT_MODEL.md    leak/cheat vectors and mitigations
│   ├── ADOPTION.md        go-to-market plan and pricing
│   ├── ROADMAP.md         90-day, 6-month, 12-month milestones
│   └── MOBILE.md          Android architecture (design only for now)
├── server/                Node.js + TypeScript backend
├── client-web/            React PWA — kiosk-mode exam client
├── shared/                protocol types, crypto primitives, validation
└── scripts/               dev setup, mock exam generation, load testing
```

The browser-based PWA is the v1 client. A native Android client is in the roadmap but is not a v1 deliverable; a web PWA covers roughly 90% of the realistic surface area, and shipping it first lets us prove the protocol without spending six months in Play Store review and OEM fragmentation hell.

---

## Tech principles

We have made the following choices and we are not relitigating them in pull requests:

1. **TypeScript everywhere.** One language across server, client, and shared. No premature microservices. One repo.
2. **libsodium for crypto.** No hand-rolled primitives. Ever. If you find yourself reaching for `crypto.subtle` directly, stop, and use `libsodium-wrappers` instead.
3. **WebAuthn for device attestation.** Combined with a custom liveness check for the biometric. No Aadhaar dependency anywhere in the stack — this protocol must work in jurisdictions that don't have a national ID, and it must work for diaspora candidates writing the same exam from overseas.
4. **Signed append-only logs, not blockchain.** "Public tamper-evident log" does not mean a chain of proof-of-work blocks. It means a Certificate-Transparency-style Merkle log signed by an independent operator, with witnesses. The threat model does not require Byzantine fault tolerance among mutually distrusting strangers; it requires public auditability of timestamps. Use the simpler tool.
5. **Open source from day one.** MIT. Public GitHub. No private "enterprise" core. The hosted service is a paid SaaS wrapper over the same open code.
6. **MVP requirement.** The 12-week milestone is a real 100-candidate exam, end-to-end, on commodity laptops, with one of the private partners. If we cannot demonstrate that, nothing else matters.

---

## What we are explicitly not building

- A blockchain anything.
- An Aadhaar integration.
- A native iOS or Android app in v1.
- A question-bank authoring tool. We ingest existing banks in a documented format; authoring is not our problem.
- A pitch deck for the Ministry of Education.

---

## Getting started

This section will fill in as the reference implementation lands. For now, the right entry points are:

1. Read `/docs/PROTOCOL.md` to understand the wire-level design.
2. Read `/docs/THREAT_MODEL.md` to understand what we are defending against and what we are explicitly out of scope on.
3. Read `/docs/ADOPTION.md` to understand who we are selling to and why.
4. Read `/docs/ROADMAP.md` to see what's shipping when.

If you are a developer looking to contribute, the `server/` and `client-web/` packages will have their own READMEs once they are scaffolded. The protocol spec is the contract between them; if you change one, you change the other, and you update the spec.

---

## License

MIT. See `LICENSE`. Use it. Fork it. Ship it. Build a competing implementation. Build a commercial wrapper. Just don't claim the protocol is yours.

---

## Status

Pre-alpha. The protocol spec is the source of truth; the reference implementation is being built against it. No production deployments yet. If you are an exam body and want to be the first partner pilot, that conversation is open — see `/docs/ADOPTION.md`.
