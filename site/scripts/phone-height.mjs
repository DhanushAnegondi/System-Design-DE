// Page height of every concept and question page at 390 x 844, as it loads (answers and reveals closed).
// Each page in a fresh profile (no reading history). From site/: node scripts/phone-height.mjs [limit]   PORT (default 3000) serves the site; LIMIT default 11000.
// Prints one line per page, tallest first, and exits 1 when a page is over the limit (lane F item 4).
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const site = `http://localhost:${process.env.PORT || 3000}`;
const limit = Number(process.argv[2] ?? process.env.LIMIT ?? 11000);
const pages = JSON.parse(readFileSync("src/generated/registry.json", "utf8"));
const path = (p) => `/${p.kind === "concept" ? "concepts" : "questions"}/${p.slug}/`;

const browser = await chromium.launch();
const rows = [];
for (const p of pages) {
  // A fresh profile per page: the reading bar stores history, and a visited page adds the header's Continue and Next lines.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const tab = await context.newPage();
  const response = await tab.goto(site + path(p), { waitUntil: "networkidle" });
  if (!response?.ok()) {
    console.error(`phone-height: ${path(p)} answered ${response?.status()}`);
    process.exit(2);
  }
  rows.push({ slug: p.slug, height: await tab.evaluate(() => document.documentElement.scrollHeight) });
  await context.close();
}
await browser.close();

rows.sort((a, b) => b.height - a.height);
for (const { slug, height } of rows) console.log(`${height > limit ? "OVER" : "ok  "} ${String(height).padStart(6)} ${slug}`);
const over = rows.filter((r) => r.height > limit).length;
console.log(`${over} of ${rows.length} pages over ${limit} px at 390`);
process.exit(over ? 1 : 0);
