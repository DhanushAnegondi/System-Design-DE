// Lever: every question route at a viewport, each architecture board frame's scrollWidth vs clientWidth.
// usage: node scripts/board-fit.mjs [baseUrl] [width] [height]   exits 1 when a board scrolls sideways.
import { chromium } from "@playwright/test";
import { readdirSync } from "node:fs";

const [base = "http://localhost:4312", w = "1280", h = "800"] = process.argv.slice(2);
const routes = readdirSync(new URL("../src/app/questions", import.meta.url), { withFileTypes: true })
  .filter((d) => d.isDirectory()).map((d) => d.name);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
let bad = 0, boards = 0;
for (const r of routes) {
  const res = await page.goto(`${base}/questions/${r}/`, { waitUntil: "load", timeout: 240000 });
  if (!res?.ok()) { console.log(`${r}	HTTP ${res?.status()}`); bad++; continue; }
  await page.waitForTimeout(1500);
  const frames = await page.evaluate(() =>
    [...document.querySelectorAll("div[role=group][aria-label]")]
      .filter((f) => getComputedStyle(f).overflowX === "auto" && f.querySelector("[data-id]"))
      .map((f) => ({ label: f.getAttribute("aria-label"), scrollWidth: f.scrollWidth, clientWidth: f.clientWidth })));
  for (const f of frames) {
    boards++;
    const scrolls = f.scrollWidth > f.clientWidth;
    if (scrolls) bad++;
    console.log(`${r}\t${f.label}\t${f.scrollWidth} vs ${f.clientWidth}\t${scrolls ? "SCROLLS" : "fits"}`);
  }
  if (!frames.length) console.log(`${r}\t(no board)`);
}
console.log(`${w}x${h}: ${boards} boards, ${bad} scroll`);
await browser.close();
process.exit(bad ? 1 : 0);
