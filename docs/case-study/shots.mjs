// Proof screenshots of the built public site, for the public README.
// Run: node "docs/case-study/shots.mjs" [baseUrl=http://localhost:4331] [outDir=docs/case-study/figures]  (serve site/out first)
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const base = (process.argv[2] ?? "http://localhost:4331").replace(/\/$/, "");
const out = resolve(process.argv[3] ?? join(here, "figures"));
mkdirSync(out, { recursive: true });

// playwright lives in a site/node_modules: the dev repo's, or the export copy named by SHOTS_NODE_MODULES.
const require = createRequire(process.env.SHOTS_NODE_MODULES ? join(process.env.SHOTS_NODE_MODULES, "x.js") : join(here, "../../site/package.json"));
const { chromium } = require("playwright");

const QUESTION = "/questions/idempotent-hourly-orders-load/";
const CONCEPT = "/concepts/iceberg-one-commit/";

const browser = await chromium.launch();

/** Open a page in its own context so theme and viewport never leak between shots. */
async function open(path, { width = 1440, height = 900, colorScheme = "light" } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion: "reduce", deviceScaleFactor: 1 });
  // The site reads its theme from localStorage, not from prefers-color-scheme.
  await context.addInitScript((t) => localStorage.setItem("theme", t), colorScheme);
  const page = await context.newPage();
  await page.goto(base + path, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  return { page, context };
}

async function shot(name, path, opts, act) {
  const { page, context } = await open(path, opts);
  const target = act ? await act(page) : page;
  await page.waitForTimeout(400); // let reduced-motion transitions settle
  const file = join(out, name);
  await (target === page ? page.screenshot({ path: file }) : target.screenshot({ path: file }));
  await context.close();
  console.log("wrote", file);
}

await shot("proof-home-1440.png", "/");
// Step 6 of 13: the first commit's files are in the block, so the shot shows the mechanism, not an empty table.
const midStep = async (page) => {
  const next = page.getByRole("group", { name: "Step controls" }).getByRole("button", { name: "next" });
  for (let i = 0; i < 6; i++) await next.click();
  await page.mouse.move(0, 0);
  await page.evaluate(() => window.scrollTo(0, 0));
  return page;
};
await shot("proof-concept-top-1440.png", CONCEPT, {}, midStep);
await shot("proof-concept-top-1440-dark.png", CONCEPT, { colorScheme: "dark" }, midStep);
await shot("proof-question-top-390.png", QUESTION, { width: 390, height: 844 });

// The board and the stage live behind the question page's Static / Interactive switch.
const interactive = async (page) => {
  await page.getByRole("radio", { name: "Interactive" }).click();
  await page.getByRole("radio", { name: "idempotent load" }).click();
  const walkthrough = page.getByRole("region", { name: "Pipeline walkthrough" });
  await walkthrough.scrollIntoViewIfNeeded();
  return walkthrough;
};

// Hovering a node opens its inspect card, which sits inside the walkthrough's box.
await shot("proof-board-1440.png", QUESTION, {}, async (page) => {
  const walkthrough = await interactive(page);
  await page.getByRole("button", { name: /^PyIceberg load:/ }).hover();
  return walkthrough;
});

// Five clicks on next: step 6 of 14.
await shot("proof-stage-1440.png", QUESTION, {}, async (page) => {
  const walkthrough = await interactive(page);
  const next = page.getByRole("group", { name: "Step controls" }).getByRole("button", { name: "next" });
  for (let i = 0; i < 5; i++) await next.click();
  await page.mouse.move(0, 0);
  return walkthrough;
});

// Open the first practice answer and shoot the whole Practice section.
await shot("proof-practice-1440.png", CONCEPT, {}, async (page) => {
  const section = page.locator('[data-section="practice"]');
  await section.scrollIntoViewIfNeeded();
  await section.locator("[data-practice-question] summary").first().click();
  return section;
});

await browser.close();
