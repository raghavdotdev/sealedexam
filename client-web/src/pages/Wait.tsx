import React, { useEffect, useState } from "react";
import { downloadBlob, getKeyRelease, getManifest, type ExamManifest } from "../lib/api.js";
import { unsealPaper } from "../lib/unseal.js";
import type { Session } from "../App.js";

interface Props {
  session: Session;
  onUnsealed(): void;
}

type State =
  | { kind: "loading_manifest" }
  | { kind: "downloading_blob"; manifest: ExamManifest; progress: number }
  | { kind: "waiting_for_t0"; manifest: ExamManifest; blob: Uint8Array }
  | { kind: "unsealing"; manifest: ExamManifest; blob: Uint8Array }
  | { kind: "error"; detail: string };

export function WaitPage(props: Props): JSX.Element {
  const [state, setState] = useState<State>({ kind: "loading_manifest" });

  useEffect(() => {
    let cancelled = false;
    (async (): Promise<void> => {
      try {
        const manifest = await getManifest(props.session.examId);
        if (cancelled) return;
        setState({ kind: "downloading_blob", manifest, progress: 0 });
        const blob = await downloadBlob(props.session.examId);
        if (cancelled) return;
        setState({ kind: "waiting_for_t0", manifest, blob });
      } catch (e) {
        if (!cancelled) {
          setState({ kind: "error", detail: (e as Error).message });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [props.session.examId]);

  useEffect(() => {
    if (state.kind !== "waiting_for_t0") return;
    const tick = async (): Promise<void> => {
      if (Date.now() < Date.parse(state.manifest.t0)) return;
      try {
        const { keyRelease } = await getKeyRelease(props.session.examId);
        const result = unsealPaper({
          manifest: state.manifest,
          blob: state.blob,
          keyRelease,
        });
        if (!result.ok) {
          setState({
            kind: "error",
            detail: `unseal failed: ${result.error.kind}`,
          });
          return;
        }
        // Hand the plaintext paper to a global volatile store. The ExamPage
        // reads it from there; nothing persists.
        (window as Window & { __sealedExamPaper?: Uint8Array }).__sealedExamPaper =
          result.paper;
        props.onUnsealed();
      } catch (e) {
        const msg = (e as Error).message;
        // 425 / not_yet_released is expected before T0; retry.
        if (msg.includes("not_yet_released") || msg.includes("425")) return;
        setState({ kind: "error", detail: msg });
      }
    };
    const id = setInterval(() => {
      void tick();
    }, 2000);
    void tick();
    return () => clearInterval(id);
  }, [state, props]);

  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>Pre-exam</h2>
      {state.kind === "loading_manifest" && <p>Fetching exam manifest…</p>}
      {state.kind === "downloading_blob" && (
        <>
          <p>Downloading sealed paper. This is encrypted and cannot be read yet.</p>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem" }}>
            T0 (exam-start): {state.manifest.t0}
          </p>
        </>
      )}
      {state.kind === "waiting_for_t0" && (
        <>
          <p>Sealed paper downloaded. Waiting for key release at T0.</p>
          <p style={{ color: "var(--muted)" }}>T0: {state.manifest.t0}</p>
          <p style={{ color: "var(--muted)" }}>
            Now: <CountdownTo iso={state.manifest.t0} />
          </p>
        </>
      )}
      {state.kind === "unsealing" && <p>Unsealing…</p>}
      {state.kind === "error" && (
        <p style={{ color: "var(--err)" }}>Error: {state.detail}</p>
      )}
    </section>
  );
}

function CountdownTo(props: { iso: string }): JSX.Element {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  const target = Date.parse(props.iso);
  const ms = target - now;
  if (ms <= 0) return <span>T0 reached, fetching key…</span>;
  const s = Math.floor(ms / 1000);
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return (
    <span>
      T-{mm}:{ss.toString().padStart(2, "0")}
    </span>
  );
}
