// Shoots the boards the connector-arrow change is judged on. Usage: node scripts/shoot-arrows.mjs <base url> <before|after>
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const [base, prefix] = process.argv.slice(2);
const dir = "../results/batch9/arrows";
mkdirSync(dir, { recursive: true });
const shots = [
  ["circuit-states-1440", "circuit-breaker", "Three states", 1440],
  ["circuit-production-1440", "circuit-breaker", "In production", 1440],
  ["circuit-production-390", "circuit-breaker", "In production", 390],
  ["idempotency-keys-1440", "idempotency-keys", null, 1440],
];
const browser = await chromium.launch();
for (const [name, slug, tab, width] of shots) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  await page.goto(`${base}/concepts/${slug}/`, { waitUntil: "networkidle" });
  const deck = page.locator(".sd-board-deck").first();
  if (tab) await deck.getByRole("tab", { name: tab }).click();
  await page.evaluate(() => document.fonts.ready);
  // The site header is fixed and would cover the top of a tall board.
  await page.addStyleTag({ content: "header, nav { visibility: hidden }" });
  await deck.locator("[role=tabpanel]:visible").screenshot({ path: `${dir}/${prefix}-${name}.png` });
  await page.close();
}
await browser.close();
console.log(`${shots.length} shots in ${dir}`);
