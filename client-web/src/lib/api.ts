/**
 * Thin fetch wrappers around the reference server. Errors are surfaced as
 * thrown values; callers handle them.
 */

import type {
  KeyRelease,
  SeatTicket,
  SignedAnswer,
} from "@sealedexam/shared";

const base = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status} ${res.statusText}: ${text}`);
  }
  return (await res.json()) as T;
}

export interface ExamManifest {
  examId: string;
  paperVersion: number;
  sealedAt: string;
  blobSha256: string;
  abPublicKey: string;
  abSignature: string;
  nonce: string;
  ad: string;
  t0: string;
  t1: string;
  status: "SEALED" | "KEY_RELEASED" | "ENDED";
}

export async function getManifest(examId: string): Promise<ExamManifest> {
  return request<ExamManifest>(`/exam/${encodeURIComponent(examId)}/manifest`);
}

export async function downloadBlob(examId: string): Promise<Uint8Array> {
  const res = await fetch(`${base}/exam/${encodeURIComponent(examId)}/blob`);
  if (!res.ok) throw new Error(`blob download failed: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

export async function register(input: {
  examId: string;
  candidateId: string;
  seatId: string;
  webauthnPublicKey: string;
  faceHash: string;
}): Promise<{ ticket: SeatTicket }> {
  return request<{ ticket: SeatTicket }>("/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getKeyRelease(examId: string): Promise<{ keyRelease: KeyRelease }> {
  return request<{ keyRelease: KeyRelease }>(
    `/exam/${encodeURIComponent(examId)}/key`,
  );
}

export async function submitAnswer(
  examId: string,
  answer: SignedAnswer,
): Promise<{ status: string }> {
  return request<{ status: string }>(`/exam/${encodeURIComponent(examId)}/answer`, {
    method: "POST",
    body: JSON.stringify(answer),
  });
}
