import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Dev: the API runs elsewhere (yarn server:light on :3005, or a test container). Point at it with
// HALOHIVE_API_TARGET. Production: the server serves dist/ itself, so requests stay same-origin.
const apiTarget = process.env.HALOHIVE_API_TARGET || "http://localhost:3005";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    port: 7270,
    host: true,
    proxy: {
      "/v1": { target: apiTarget, changeOrigin: true, ws: true },
      "/v2": { target: apiTarget, changeOrigin: true },
      "/install.sh": { target: apiTarget, changeOrigin: true },
    },
  },
  build: { target: "es2022", sourcemap: true },
  test: { environment: "node", include: ["src/**/*.test.ts", "src/**/*.test.tsx"] },
});
