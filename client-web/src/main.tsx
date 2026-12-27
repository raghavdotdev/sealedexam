import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import { initCrypto } from "@sealedexam/shared";

async function bootstrap(): Promise<void> {
  await initCrypto();
  const el = document.getElementById("root");
  if (!el) throw new Error("missing #root");
  createRoot(el).render(<App />);
}

bootstrap().catch((err: unknown) => {
  console.error("bootstrap failed", err);
  document.body.innerText = "Failed to initialize SealedExam client. Reload.";
});
