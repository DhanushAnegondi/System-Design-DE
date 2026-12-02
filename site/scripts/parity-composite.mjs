// Side-by-side composite: lab screenshot on the left, prototype reference(s) to the right, at full size.
// Usage: node scripts/parity-composite.mjs <out.png> <screenshot.png> <reference.png>...
// Renders with the Chromium that Playwright already installs, so there is no image library to add.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, dirname } from "node:path";
import { chromium } from "@playwright/test";

const [out, shot, ...refs] = process.argv.slice(2);
if (!refs.length) {
  console.error("usage: node scripts/parity-composite.mjs <out.png> <screenshot.png> <reference.png>...");
  process.exit(2);
}
if (!existsSync(shot)) {
  console.error(`missing screenshot: ${shot}`);
  process.exit(1);
}
const absent = refs.filter((ref) => !existsSync(ref));
if (absent.length) {
  for (const ref of absent) console.error(`missing reference: ${ref}`);
  process.exit(1);
}

const panel = (file, label) =>
  `<figure><figcaption>${label}</figcaption>` +
  `<img src="data:image/png;base64,${readFileSync(file).toString("base64")}"></figure>`;
const html =
  "<style>body{margin:0;display:flex;gap:16px;width:max-content;align-items:flex-start;background:#d6336c}" +
  "figure{margin:0}figcaption{font:16px monospace;color:#fff;padding:6px 8px}img{display:block}</style>" +
  panel(shot, "lab") +
  refs.map((ref) => panel(ref, `reference: ${basename(ref)}`)).join("");

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(html, { waitUntil: "load" });
  mkdirSync(dirname(out), { recursive: true });
  await page.screenshot({ path: out, fullPage: true });
} finally {
  await browser.close();
}
