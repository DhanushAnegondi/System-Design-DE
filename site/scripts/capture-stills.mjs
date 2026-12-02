// The home cards' stills: each built page's own stage at its first step, from a running site.
// node scripts/capture-stills.mjs [base url] [slug]
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:4310";
const pages = JSON.parse(readFileSync(new URL("../src/generated/registry.json", import.meta.url), "utf-8"));
mkdirSync(new URL("../public/stills/", import.meta.url), { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, reducedMotion: "reduce" });
for (const { slug, kind, listing } of pages.filter((p) => (process.argv[3] ? p.slug === process.argv[3] : p.slug !== "modeling-method"))) {
  // Boards-first pages keep the stage behind the interactive view.
  // Same rule as routeOf in src/lib/register.ts: only concepts have their own route.
  await page.goto(`${base}/${kind === "concept" ? "concepts" : "questions"}/${slug}/?view=interactive`, { waitUntil: "networkidle" });
  // A concept's drawing is [data-walkthrough-stage], the question's #pipeline-stage.
  await page.getByRole("button", { name: /next/i }).first().click();
  await page.waitForTimeout(1500);
  const stage = page.locator("[data-walkthrough-stage], #pipeline-stage").first();
  await stage.screenshot({ path: fileURLToPath(new URL(`../public${listing.media.src}`, import.meta.url)), style: "nextjs-portal { display: none }" });
  console.log(listing.media.src);
}
await browser.close();
