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
    environment: "jsdom",
    // Relative globs only: the project path has spaces and parentheses (VT-01).
    include: ["tests/{unit,component}/**/*.test.{ts,tsx}"],
  },
});
