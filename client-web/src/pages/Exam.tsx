import React, { useEffect, useMemo, useRef, useState } from "react";
import { crypto as cryptoLib, type SignedAnswer } from "@sealedexam/shared";
import { submitAnswer } from "../lib/api.js";
import { loadOrCreateIdentity, signAnswerPayload } from "../lib/identity.js";
import { KioskRuntime, type Incident } from "../lib/kiosk.js";
import type { Session } from "../App.js";

interface PaperQuestion {
  id: string;
  type: "mcq";
  stem: string;
  options: string[];
}

interface Paper {
  title: string;
  instructions: string;
  questions: PaperQuestion[];
}

export function ExamPage(props: { session: Session }): JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [paper, setPaper] = useState<Paper | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<string>("");

  // Pull the plaintext paper handed off by WaitPage.
  useEffect(() => {
    const win = window as Window & { __sealedExamPaper?: Uint8Array };
    const buf = win.__sealedExamPaper;
    if (!buf) {
      setStatus("ERROR: paper not in memory; restart and re-unseal.");
      return;
    }
    try {
      const json = new TextDecoder().decode(buf) as string;
      const parsed = JSON.parse(json) as Paper;
      setPaper(parsed);
    } catch (e) {
      setStatus(`ERROR: failed to parse paper: ${(e as Error).message}`);
    }
    // Volatile: drop the global reference once parsed so the plaintext is
    // not addressable from elsewhere. The Uint8Array itself remains in
    // closure scope here.
    delete win.__sealedExamPaper;
  }, []);

  // Engage kiosk runtime once the paper is rendered.
  useEffect(() => {
    if (!paper) return;
    if (!rootRef.current) return;
    const kiosk = new KioskRuntime({
      onIncident: (i) => setIncidents((prev) => [...prev, i]),
    });
    void kiosk.engage(rootRef.current);
    return () => kiosk.release();
  }, [paper]);

  async function commitAnswer(qId: string, choice: number): Promise<void> {
    setAnswers((prev) => ({ ...prev, [qId]: choice }));
    const identity = loadOrCreateIdentity(props.session.candidateId);
    const submittedAt = new Date().toISOString();
    const nonce = cryptoLib.toHex(cryptoLib.randomBytes(16));
    const payload = cryptoLib.toHex(new TextEncoder().encode(String(choice)));
    const candidateSignature = signAnswerPayload(identity, {
      protocolVersion: 0x01,
      examId: props.session.examId,
      candidateId: props.session.candidateId,
      questionId: qId,
      payload,
      submittedAt,
      nonce,
    });
    const signed: SignedAnswer = {
      protocolVersion: 0x01,
      examId: props.session.examId,
      candidateId: props.session.candidateId,
      questionId: qId,
      payload,
      submittedAt,
      nonce,
      candidateSignature,
    };
    try {
      const r = await submitAnswer(props.session.examId, signed);
      setStatus(`Q${qId} → ${r.status} (${new Date().toLocaleTimeString()})`);
    } catch (e) {
      setStatus(`Q${qId} → submit error: ${(e as Error).message}`);
    }
  }

  const incidentBadge = useMemo(() => {
    if (incidents.length === 0) return null;
    return (
      <div
        style={{
          position: "fixed",
          top: 10,
          right: 10,
          background: "var(--warn)",
          color: "#0b1020",
          padding: "0.4rem 0.7rem",
          borderRadius: 6,
          fontWeight: 600,
        }}
      >
        {incidents.length} incident{incidents.length > 1 ? "s" : ""} logged
      </div>
    );
  }, [incidents.length]);

  if (!paper) {
    return (
      <section className="panel">
        <h2 style={{ marginTop: 0 }}>Loading paper…</h2>
        <p>{status || "Decrypting and rendering."}</p>
      </section>
    );
  }

  return (
    <div ref={rootRef} style={{ position: "relative" }}>
      {incidentBadge}
      <section className="panel">
        <h2 style={{ marginTop: 0 }}>{paper.title}</h2>
        <p style={{ color: "var(--muted)" }}>{paper.instructions}</p>
        <ol style={{ paddingLeft: "1.2rem" }}>
          {paper.questions.map((q) => (
            <li key={q.id} style={{ margin: "1rem 0" }}>
              <div style={{ marginBottom: "0.5rem" }}>{q.stem}</div>
              <div style={{ display: "grid", gap: "0.35rem" }}>
                {q.options.map((opt, i) => (
                  <label key={i} style={{ cursor: "pointer" }}>
                    <input
                      type="radio"
                      name={q.id}
                      checked={answers[q.id] === i}
                      onChange={() => {
                        void commitAnswer(q.id, i);
                      }}
                    />{" "}
                    {opt}
                  </label>
                ))}
              </div>
            </li>
          ))}
        </ol>
        {status && (
          <p
            style={{
              color: "var(--ok)",
              fontFamily: "ui-monospace, SFMono-Regular, monospace",
              fontSize: "0.85rem",
            }}
          >
            {status}
          </p>
        )}
      </section>
    </div>
  );
}
