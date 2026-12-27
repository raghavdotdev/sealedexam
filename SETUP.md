# Local setup

This is the cold-start guide for running the SealedExam reference
implementation locally. The repository contains a working server, a working
browser PWA client, and a sealing script that takes you from a plaintext paper
to a sealed-and-broadcast exam in under a minute.

## Prerequisites

- Node.js ≥ 20 (tested on Node 22).
- A C toolchain for `better-sqlite3` (XCode CLT on macOS; `build-essential`
  on Debian/Ubuntu). If you only want to typecheck and exercise the crypto
  layer, you can install with `npm install --ignore-scripts` and skip
  `better-sqlite3`'s native build.

## Install

```bash
npm install
```

A `postinstall` hook fixes a known packaging quirk in `libsodium-wrappers`
(its ESM bundle imports a sibling file from a different package); the hook
copies the dependency into place. If you re-install or update dependencies,
the hook re-runs.

## Typecheck

```bash
npm run typecheck
```

Runs `tsc --noEmit` across all four workspaces (`shared`, `server`,
`scripts`, `client-web`). Used by CI; should be clean at all times on `main`.

## Build

```bash
npm run build
```

Builds the publishable JS for `shared`, `server`, and `client-web`. The
`scripts` workspace runs via `tsx` and does not require a build.

## Boot a dev exam end-to-end

In three terminals from the repository root:

**Terminal 1 — the server (AB / EB / KC / Public Log co-located, dev only):**

```bash
npm run dev:server
```

First boot generates `server/data/dev-keys.json` (the dev keyring) and
creates `server/data/sealedexam.sqlite`. Production deployments NEVER do this
— production keys live in HSMs and the protocol's actors live in distinct
organizations. See `/docs/PROTOCOL.md` §2.

**Terminal 2 — seal a paper:**

```bash
npm run seal-paper
```

With no arguments this seals `scripts/mock-paper.json` as `EXAM-DEV` with
T0 = now + 5 minutes. Override with `--exam`, `--t0`, `--duration-min`,
`--paper`. The script:

1. Reads the AB private key from `server/data/dev-keys.json`.
2. Generates a fresh K.
3. Seals the paper with XChaCha20-Poly1305.
4. Signs the sealed blob with the AB's Ed25519 key.
5. Seals K under the KC's X25519 public key.
6. Zeros K locally.
7. Posts the sealed blob and the wrapped K to the server's
   `/admin/register-exam` endpoint.
8. Server escrows the wrapped K and appends a `PAPER_SEALED` record to the
   Public Log.

**Terminal 3 — the browser PWA:**

```bash
npm run dev:client
```

Visit `http://localhost:5173`. Register a candidate (any candidate ID and
seat ID), then the client downloads the sealed blob, waits for T0, fetches
the released key, verifies the Public Log inclusion proof, decrypts the
paper, and runs the kiosk-locked exam UI.

To advance T0 manually in dev (skip the wait):

```bash
curl -X POST 'http://localhost:4000/exam/EXAM-DEV/release?force=1'
```

The `force=1` flag is a dev override that is not present in production.

## Layout

```
.
├── docs/
│   ├── README.md            project overview
│   ├── PROTOCOL.md          formal spec
│   ├── THREAT_MODEL.md      threat model
│   ├── ADOPTION.md          go-to-market plan
│   ├── ROADMAP.md           engineering roadmap
│   └── MOBILE.md            Android architecture design note
├── shared/                  protocol types, crypto, Public Log
├── server/                  Express + SQLite reference server
├── client-web/              React PWA exam client
├── scripts/                 seal-paper, libsodium-esm fix
├── LICENSE                  MIT
├── package.json             monorepo root
├── tsconfig.base.json       strict TS config
└── SETUP.md                 this file
```

## What works end-to-end in v0.1

- Paper sealing (XChaCha20-Poly1305 AEAD with Ed25519 AB signature).
- Sealed-box key escrow at the KC.
- Public Log: RFC-6962-style Merkle tree, signed tree heads, inclusion
  proofs that pass verification across non-power-of-two tree sizes.
- Candidate registration with Ed25519 (placeholder for WebAuthn).
- Key release at T0, with KC signature and log inclusion proof.
- Client-side blob download, manifest verification, unseal handshake,
  AB-signature verification, log-inclusion verification, AEAD decryption.
- Continuous signed-answer submission with replay protection (per-answer
  nonces, idempotent acceptance).
- Browser kiosk runtime: fullscreen, focus loss, visibility, contextmenu,
  copy/paste suppression and incident logging.

## What v0.1 does NOT yet do

- WebAuthn (we use deterministic Ed25519 placeholders client-side).
- Live face matching (placeholder hash).
- Threshold key custody (single-custodian only; v1.x).
- Native mobile client (see `/docs/MOBILE.md`).
- Proctoring video stream and AI analysis.
- Postgres backend (SQLite only).
- Production deployment story for KC and Log as separate organizations.

These are tracked in `/docs/ROADMAP.md`.
