import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@sealedexam/shared": path.resolve(__dirname, "../shared/src/index.ts"),
    },
  },
  // libsodium's ESM bundle uses top-level await, which needs an ES2022 target.
  build: { target: "es2022" },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ""),
      },
    },
  },
});
