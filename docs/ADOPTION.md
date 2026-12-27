# SealedExam Adoption Plan

**Version:** 0.1
**Audience:** Founders, BD, anyone deciding which exam body to call first.

This document is the go-to-market plan for SealedExam. The protocol and the reference implementation are open source under MIT. We make money — and we ensure the project survives — through a paid hosted service for organizations that don't want to operate their own infrastructure.

The core thesis: **we will not pitch the government as v1's primary customer.** Government exam bodies are slow, structurally conflicted, and politically dangerous to be associated with too early. Private adopters are faster, have cleaner reputational incentives, and a single successful deployment with one of them is worth more than five years of government lobbying. After two to three credible private deployments, the government bodies have no excuse left, and they come to us.

---

## 1. The customer segments, ranked

### Tier 1 — Private universities and college consortia

The fastest, cleanest first market. These institutions run their own entrance exams and end-semester exams; they care intensely about reputation; they have committed budgets; they have small enough cohorts (1,000–15,000 candidates per exam) to make an MVP deployment realistic; and they have empowered decision-makers (a registrar, a VP-Academics) who can sign a pilot contract in a quarter.

**First-call list:**

- **Ashoka University** — runs Ashoka Aptitude Test (AAT). ~10K applicants. Highly reputation-sensitive. Closest to a "first paying customer" profile.
- **Krea University** — small cohort, design-forward leadership, willing to be a reference customer.
- **FLAME University** — Pune-based, similar profile to Krea.
- **Plaksha University** — engineering-focused, technically literate decision-makers; the protocol will sell itself there.
- **BITS Pilani** — BITSAT runs ~300K candidates over a multi-week window; large but tractable.
- **OP Jindal Global University** — JGU runs LSAT-India among others; high-stakes admissions exam, large enough cohort to matter, small enough to pilot.
- **Independent IIT departmental exams** — not JEE itself, but department-level qualifying and PhD entrance exams. The departments choose their own tools.

**What we offer Tier 1:**

A pilot deployment for one exam cycle, hosted by us, at significantly reduced cost (or free) in exchange for case-study rights and a multi-cycle commitment if it works.

### Tier 2 — Professional certification bodies

Standardized, high-stakes, conducted at scale, repeatable annually. These bodies already pay vendors (Pearson VUE, Prometric) tens of millions of rupees per cycle. The pitch: same delivery quality, fraction of the cost, source-auditable infrastructure they can self-host if they want.

**First-call list:**

- **NSE Academy** (NCFM certifications) — finance certifications, large recurring volume.
- **Insurance Institute of India** (III) — insurance underwriter certifications.
- **Indian Institute of Banking and Finance** (IIBF) — JAIIB, CAIIB. Large, recurring, currently delivered through Pearson VUE-equivalent vendors.
- **ICAI / ICSI / ICAI-CMA** — chartered accountants, company secretaries, cost accountants. Conservative organizations but the scandal exposure makes them an interesting "we know what just happened to NEET; here's the fix" pitch.
- **NIIT, Aptech certification programs** — internal proctored certification.
- **Trinity College London / RCM exams in India** — music certifications going digital.

**What we offer Tier 2:**

A direct competitor positioning to Pearson VUE / Prometric. Lower per-candidate cost, source-auditable, no foreign data sovereignty issues. SLA-backed hosted service.

### Tier 3 — Corporate aptitude testing at national scale

The volume play. TCS NQT alone delivers exams to ~500K candidates per cycle. These exams are not as high-stakes per candidate as NEET, but reputation matters to the hiring company (a leaked TCS NQT is embarrassing), the volume is enormous, and the buyer is a sophisticated tech procurement team.

**First-call list:**

- **TCS iON** (operates NQT and a portfolio of exams for third parties) — could be a partner, not just a customer. They have the field operations; we have the delivery protocol.
- **Infosys** (InfyTQ, Power Programmer hiring) — internal.
- **Accenture, Wipro, Capgemini, Cognizant hiring teams** — annual aptitude rounds.
- **Talent assessment platforms** — Mettl (now part of Mercer), Aspiring Minds (SHL), HackerEarth Assessments. Again — partners or customers.

**What we offer Tier 3:**

White-labeled hosted service. They sell to their end-customer (the hiring company); we power the delivery. Pricing per-candidate, volume-tiered.

### Tier 4 — Government boards (the eventual target, not the first call)

UGC-NET, NTA's full portfolio, state PSCs, RRB, SSC. These are who we built the protocol for, in terms of public impact. They are not who we build the company on first.

The right approach to government: appear in the room only when invited, with two or three private case studies under our belt, and let the public pressure from past leak scandals carry the political weight. We do not lobby. We let our adopters do it.

---

## 2. Pricing model

### Open source (free, MIT)

The protocol, the reference server, the reference client, the threat model, and every line of code in this repo. An exam body can self-host the entire stack at zero license cost.

### Hosted service (paid)

The pitch: "Most of you don't want to operate a horizontally-scaled attestation service with sub-second SLA at T₀ for 10K simultaneous candidates. We do that for you."

Pricing tiers (working numbers, to be calibrated against first deal):

| Tier               | Per-candidate, per exam | Includes                                                            |
|--------------------|-------------------------|---------------------------------------------------------------------|
| Pilot              | ₹0 for the first cycle  | Single exam, ≤2,000 candidates, our team co-ops the delivery.       |
| Standard           | ₹40–80 per candidate    | Hosted EB stack, broadcast operators, default Public Log, 24/7 ops. |
| High-assurance     | ₹120–200 per candidate  | Adds threshold key custody, multi-PL deployment, custom integrations.|
| Enterprise self-host| ₹annual platform fee + per-candidate | Customer runs the stack; we provide support, updates, SLAs. |

For comparison, Pearson VUE charges roughly $25–60 per candidate (₹2,000–5,000) for proctored delivery. Our high-assurance tier is an order of magnitude cheaper and the customer can audit the source.

### Other revenue lines (later)

- **Public Log operator** — operate a credible, witnessed log as a service. Recurring SaaS.
- **Audit and compliance certification** — third-party security review packages for organizations adopting the protocol.
- **Question-bank ingestion tooling** — paid converters from legacy formats (Word, custom XML) into a SealedExam-ingestable format.

We do **not** build:

- A question-bank authoring tool (commoditized market, not our edge).
- An LMS or learning platform (not adjacent enough).
- A government RFP response factory (kills small teams).

---

## 3. Comparison vs. existing proctoring tools

The honest table. This belongs on the marketing site too.

| Capability                                | Pearson VUE / Prometric | Mettl / SHL  | ProctorU / Honorlock | SealedExam              |
|-------------------------------------------|-------------------------|--------------|----------------------|-------------------------|
| Pre-exam paper leak prevention            | Operational (centers)   | None (paper exists server-side) | None | Cryptographic (no plaintext exists) |
| Public auditability of key release        | None                    | None         | None                 | Public Log              |
| Source-auditable                          | No                      | No           | No                   | Yes (MIT)               |
| Self-hostable                             | No                      | No           | No                   | Yes                     |
| Data sovereignty (India)                  | Limited                 | Yes          | No                   | Yes                     |
| Per-candidate cost                        | ₹2,000–5,000            | ₹300–800     | ₹500–1,500           | ₹40–200                 |
| Continuous live proctoring                | Yes (centers)           | Yes (AI)     | Yes (human+AI)       | Yes (AI, human optional)|
| Behavioral biometrics                     | Limited                 | Yes          | Yes                  | Yes                     |
| Device attestation                        | Center-managed          | Limited      | Browser-only         | WebAuthn + face         |
| Open standard                             | No                      | No           | No                   | Yes                     |

The columns we lose on for v1: brand recognition, operational track record, in-person test-center network. The first we accept. The second we earn with each successful deployment. The third we don't need — our model is at-device, not at-center.

---

## 4. The first 12 months of BD

The roadmap document (`/docs/ROADMAP.md`) breaks down the engineering milestones. This is the customer-acquisition timeline that runs alongside it.

**Months 1–3.** Two warm-intro conversations with Tier 1 universities. Goal: signed pilot agreement with one. Engineering goal in the same window: working MVP for that pilot's expected cohort.

**Months 4–6.** Execute the first pilot. Goal: clean delivery, no incidents, written case study published. Begin two more Tier 1 conversations and one Tier 2 conversation in parallel.

**Months 7–9.** Second and third paid deployments. Public Log operator beta. First witness-as-a-service partner. First conference talk (we want a published security audit).

**Months 10–12.** Tier 2 deal closed. Begin Tier 3 conversations (TCS iON-class partner). At this point we have three to five live case studies and the government starts noticing on its own. We do not initiate that conversation.

---

## 5. Risks to the adoption plan

- **A Tier 1 pilot fails publicly.** Mitigation: shadow-mode for the first half of the first exam (legacy delivery is the primary; we run alongside and compare). No customer takes on full delivery risk in the first cycle.
- **A regulator (UGC, AICTE) issues guidance favoring an incumbent vendor.** Possible but slow. The open-source, source-auditable angle is our defense in any regulatory conversation.
- **A founder-led incumbent (Mettl, Eklavvya) ships a similar protocol.** Unlikely from incumbents (it cannibalizes their existing margin) but possible from a well-funded startup. Our defense is the speed of first-deployment and the depth of the cryptographic story, neither of which is easy to copy in a quarter.
- **Hiring outpaces revenue.** Stay small. The team that ships v1 should fit in one room.

---

*End of v0.1 draft.*
