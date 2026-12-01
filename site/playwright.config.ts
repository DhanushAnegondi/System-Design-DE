import { defineConfig, devices } from "@playwright/test";

// One port per lab wave slot (docs/plan/06-slice-1-tickets.md, lab builds and ports).
const port = Number(process.env.PORT) || 4310;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./tests",
  testMatch: ["e2e/**/*.spec.ts", "visual/**/*.spec.ts"],
  use: { baseURL },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // A server already listening on the port (next dev, or serve out) is reused.
  webServer: {
    command: `npx next dev -p ${port}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
