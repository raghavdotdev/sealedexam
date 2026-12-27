import React, { useState } from "react";
import { crypto as cryptoLib } from "@sealedexam/shared";
import { register } from "../lib/api.js";
import { loadOrCreateIdentity } from "../lib/identity.js";
import type { Session } from "../App.js";

interface Props {
  onRegistered(s: Session): void;
}

export function RegisterPage(props: Props): JSX.Element {
  const [examId, setExamId] = useState("EXAM-DEV");
  const [candidateId, setCandidateId] = useState("");
  const [seatId, setSeatId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const identity = loadOrCreateIdentity(candidateId);

      // Dev face hash: in production this comes from the MediaPipe enrollment
      // pipeline. Here we hash a stable per-candidate stand-in so registration
      // produces a stable identity.
      const faceHash = cryptoLib.toHex(
        cryptoLib.hash(new TextEncoder().encode(`face-stub:${candidateId}`)),
      );

      await register({
        examId,
        candidateId,
        seatId,
        webauthnPublicKey: cryptoLib.toHex(identity.publicKey),
        faceHash,
      });
      props.onRegistered({ examId, candidateId, seatId });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>Register</h2>
      <p style={{ color: "var(--muted)" }}>
        Enter your seat details. In production this page is reached through a
        signed invite link from the exam body; the candidate ID and seat ID are
        prefilled and immutable.
      </p>
      <form onSubmit={onSubmit} style={{ display: "grid", gap: "0.75rem", maxWidth: 460 }}>
        <label>
          <div>Exam ID</div>
          <input
            value={examId}
            onChange={(e) => setExamId(e.target.value)}
            style={{ width: "100%" }}
          />
        </label>
        <label>
          <div>Candidate ID</div>
          <input
            value={candidateId}
            onChange={(e) => setCandidateId(e.target.value)}
            style={{ width: "100%" }}
            required
          />
        </label>
        <label>
          <div>Seat ID</div>
          <input
            value={seatId}
            onChange={(e) => setSeatId(e.target.value)}
            style={{ width: "100%" }}
            required
          />
        </label>
        <button type="submit" disabled={busy || !candidateId || !seatId}>
          {busy ? "Registering…" : "Register"}
        </button>
        {error && <p style={{ color: "var(--err)" }}>{error}</p>}
      </form>
    </section>
  );
}
