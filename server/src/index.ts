/**
 * SealedExam reference server — entrypoint.
 *
 * Wires together the four route surfaces (admin, registration, blob, keyDrop,
 * submission), boots the in-memory KC + Public Log, and starts an HTTP server.
 *
 * For dev only. Production deployments split these surfaces across at least
 * three processes (EB API, KC, Public Log) operated by distinct organizations.
 * See PROTOCOL.md §2.
 */

import express from "express";
import pino from "pino";
import { initCrypto } from "@sealedexam/shared";
import { config } from "./config.js";
import { getDb } from "./db.js";
import { loadOrCreateDevKeys } from "./devKeys.js";
import { adminRouter } from "./routes/admin.js";
import { blobRouter } from "./routes/blob.js";
import { keyDropRouter } from "./routes/keyDrop.js";
import { registrationRouter } from "./routes/registration.js";
import { submissionRouter } from "./routes/submission.js";

const log = pino({
  transport: { target: "pino-pretty", options: { singleLine: true } },
});

async function main(): Promise<void> {
  await initCrypto();
  getDb();
  await loadOrCreateDevKeys();

  const app = express();
  app.use(express.json({ limit: "16mb" }));

  app.get("/health", (_req, res) => res.json({ ok: true }));

  app.use("/", adminRouter);
  app.use("/", registrationRouter);
  app.use("/", blobRouter);
  app.use("/", keyDropRouter);
  app.use("/", submissionRouter);

  app.listen(config.port, () => {
    log.info({ port: config.port }, "SealedExam dev server listening");
    log.warn(
      "DEV MODE: AB, EB, KC, and Public Log are co-located in this process. " +
        "This is for development only and breaks the trust separation required " +
        "by the protocol. Do not deploy this configuration to production.",
    );
  });
}

main().catch((err: unknown) => {
  log.error({ err: err instanceof Error ? err.message : String(err) }, "fatal");
  process.exit(1);
});
