/**
 * Server configuration. Sourced from env in real deployments; defaults
 * suitable for `npm run dev`.
 */

import path from "node:path";

const env = process.env;

export const config = {
  port: parseInt(env["PORT"] ?? "4000", 10),
  /** SQLite file path. Use `:memory:` for tests. */
  dbPath: env["DB_PATH"] ?? path.resolve(process.cwd(), "data", "sealedexam.sqlite"),
  /**
   * Filesystem path where sealed paper blobs are stored. In production this
   * would be S3 / GCS / a CDN origin. Local dev uses a directory.
   */
  blobDir: env["BLOB_DIR"] ?? path.resolve(process.cwd(), "data", "blobs"),
  /**
   * Path to a JSON file containing the seeded long-term Ed25519 keypairs
   * used by the various actors (AB, EB, KC, log operator) in dev. Generated
   * by `npm run seal-paper` if missing. Never used in production — production
   * keys live in HSMs.
   */
  devKeysPath: env["DEV_KEYS_PATH"] ?? path.resolve(process.cwd(), "data", "dev-keys.json"),
  /**
   * Face match score threshold. Below this, unseal is denied. Calibrated
   * empirically per deployment; the value here is a reasonable default
   * for the MediaPipe face embedding pipeline used in the reference client.
   */
  faceMatchThreshold: parseFloat(env["FACE_MATCH_THRESHOLD"] ?? "0.62"),
} as const;

export type Config = typeof config;
