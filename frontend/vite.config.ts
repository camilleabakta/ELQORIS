/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": { target: "http://localhost:8000", rewrite: (p) => p.replace(/^\/api/, "/api/ui") } } },
  test: { environment: "./src/test/env.ts", setupFiles: ["./src/test/setup.ts"], css: false, include: ["src/**/*.test.{ts,tsx}"], coverage: { provider: "v8", include: ["src/**"], exclude: ["src/api/generated/**", "src/mock/**", "src/test/**", "src/main.tsx", "**/*.test.*"] } },
});
