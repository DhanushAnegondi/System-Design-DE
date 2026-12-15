import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "next/font/google": fileURLToPath(new URL("./tests/fixtures/next-font.ts", import.meta.url)),
    },
  },
  test: {
    // Keeps a run near 3 GB on a shared machine.
    maxWorkers: Math.min(3, availableParallelism()),
    projects: [
      {
        // Unit tests load Node tools (ESLint, Playwright, Prettier), which need a real Node process.
        extends: true,
        test: { name: "unit", environment: "jsdom", include: ["tests/unit/**/*.test.{ts,tsx}"] },
      },
      {
        // A new process and jsdom per file cost most of a run. A vm pool loads jsdom and the libraries
        // once per worker and still gives each file its own context, so files stay isolated.
        extends: true,
        test: {
          name: "component",
          environment: "jsdom",
          pool: "vmForks",
          // vm workers grow as they go; one that passes this is replaced.
          vmMemoryLimit: "1GB",
          // Relative globs only: the project path has spaces and parentheses (VT-01).
          include: ["tests/component/**/*.test.{ts,tsx}"],
        },
      },
    ],
  },
});
