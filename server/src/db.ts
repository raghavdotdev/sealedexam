/**
 * SQLite schema and DAO for the dev/MVP server.
 *
 * Production will migrate to Postgres. The schema here is the source of truth
 * for the data model; the Postgres migration just translates types.
 */

import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS exams (
  exam_id TEXT PRIMARY KEY,
  paper_version INTEGER NOT NULL,
  sealed_at TEXT NOT NULL,
  blob_sha256 TEXT NOT NULL,
  ab_public_key TEXT NOT NULL,
  ab_signature TEXT NOT NULL,
  nonce TEXT NOT NULL,
  ad TEXT NOT NULL,
  t0 TEXT NOT NULL,
  t1 TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('SEALED','KEY_RELEASED','ENDED'))
);

CREATE TABLE IF NOT EXISTS candidates (
  candidate_id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES exams(exam_id),
  seat_id TEXT NOT NULL,
  webauthn_public_key TEXT NOT NULL,
  face_hash TEXT NOT NULL,
  valid_from TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  eb_signature TEXT NOT NULL,
  registered_at TEXT NOT NULL,
  UNIQUE(exam_id, seat_id)
);

CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_id TEXT NOT NULL,
  candidate_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  nonce TEXT NOT NULL,
  candidate_signature TEXT NOT NULL,
  received_at TEXT NOT NULL,
  UNIQUE(exam_id, candidate_id, question_id, nonce)
);

CREATE INDEX IF NOT EXISTS idx_answers_candidate
  ON answers(exam_id, candidate_id);

CREATE TABLE IF NOT EXISTS incidents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_id TEXT NOT NULL,
  candidate_id TEXT,
  kind TEXT NOT NULL,
  detail TEXT,
  occurred_at TEXT NOT NULL
);
`;

let _db: Database.Database | undefined;

export function getDb(): Database.Database {
  if (_db) return _db;
  fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  _db = new Database(config.dbPath);
  _db.pragma("journal_mode = WAL");
  _db.pragma("foreign_keys = ON");
  _db.exec(SCHEMA);
  return _db;
}

export interface ExamRow {
  exam_id: string;
  paper_version: number;
  sealed_at: string;
  blob_sha256: string;
  ab_public_key: string;
  ab_signature: string;
  nonce: string;
  ad: string;
  t0: string;
  t1: string;
  status: "SEALED" | "KEY_RELEASED" | "ENDED";
}

export interface CandidateRow {
  candidate_id: string;
  exam_id: string;
  seat_id: string;
  webauthn_public_key: string;
  face_hash: string;
  valid_from: string;
  valid_until: string;
  eb_signature: string;
  registered_at: string;
}
