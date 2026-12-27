import React, { useState } from "react";
import { RegisterPage } from "./pages/Register.js";
import { WaitPage } from "./pages/Wait.js";
import { ExamPage } from "./pages/Exam.js";

type Phase = "register" | "wait" | "exam";

export interface Session {
  examId: string;
  candidateId: string;
  seatId: string;
}

export function App(): JSX.Element {
  const [phase, setPhase] = useState<Phase>("register");
  const [session, setSession] = useState<Session | null>(null);

  return (
    <main style={{ padding: "2rem", maxWidth: 880, margin: "0 auto" }}>
      <header style={{ marginBottom: "2rem" }}>
        <h1 style={{ margin: 0 }}>SealedExam</h1>
        <p style={{ color: "var(--muted)", marginTop: "0.25rem" }}>
          Open-source secure exam delivery — dev client
        </p>
      </header>
      {phase === "register" && (
        <RegisterPage
          onRegistered={(s) => {
            setSession(s);
            setPhase("wait");
          }}
        />
      )}
      {phase === "wait" && session && (
        <WaitPage
          session={session}
          onUnsealed={() => setPhase("exam")}
        />
      )}
      {phase === "exam" && session && <ExamPage session={session} />}
    </main>
  );
}
