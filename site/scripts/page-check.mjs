// The one layout and page-rule check of a built page (playbook SC-1, CD-1, TX-2, MI-1, W13). From site/:
//   node scripts/page-check.mjs <slug>      PORT (default 3000) is the server, OUT the folder for the shots
// Opens the page at 1440 and 390, saves the full page, each board tab and the stage's last step, and prints
// one line per fault. Exit 0 clean, 1 faults, 2 could not check.
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";

const slug = process.argv[2];
// localhost, not 127.0.0.1: Next dev does not hydrate on another host.
const site = `http://localhost:${process.env.PORT || 3000}`;
const out = resolve(process.env.OUT || join(tmpdir(), "page-check", slug ?? ""));
const hideDevBadge = { style: "nextjs-portal { display: none }" };

function stop(message) {
  console.error(`page-check: ${message}`);
  process.exit(2);
}

async function route() {
  for (const kind of ["concepts", "questions"]) {
    const url = `${site}/${kind}/${slug}/`;
    const response = await fetch(url).catch((error) => stop(`no server at ${site} (${error.cause?.code ?? error.message})`));
    if (response.ok) return url;
    if (response.status !== 404) stop(`${url} answered ${response.status}`);
  }
  stop(`no page for ${slug} under /concepts/ or /questions/ at ${site}`);
}

/** Every fault in what is on screen now. Runs in the page. */
function faults() {
  const found = [];
  const root = document.querySelector("main") ?? document.body;
  const all = [...root.querySelectorAll("*")];
  const seen = (e) => e.getClientRects().length > 0 && e.checkVisibility({ visibilityProperty: true });
  const words = (e, n = 60) => e.textContent.replace(/\s+/g, " ").trim().slice(0, n);
  const name = (e) => `${e.localName}${e.id ? `#${e.id}` : ""} "${words(e, 40)}"`;

  const sideways = document.documentElement.scrollWidth - innerWidth;
  if (sideways > 0) found.push(`sideways scroll: ${sideways} px`);

  // Every box that scrolls or cuts sideways, not only a table: a table measures clean inside its own scroll box.
  const clipped = all.filter(
    (e) =>
      seen(e) &&
      e.clientWidth > 1 &&
      e.scrollWidth > e.clientWidth + 1 &&
      getComputedStyle(e).overflowX !== "visible" &&
      !e.closest("svg, .sr-only, input, textarea, select"),
  );
  for (const e of clipped) found.push(`clipped: ${name(e)}`);

  for (const table of root.querySelectorAll("table")) {
    const rows = [...table.querySelectorAll("tbody tr")].filter(seen).length;
    const label = table.getAttribute("aria-label") ?? table.caption?.textContent ?? words(table, 40);
    // A size estimate is a calculation, one quantity a row; it holds no example data (MI-1, as ux-laws.spec.ts).
    if (rows > 5 && !label.startsWith("Size estimate")) found.push(`table "${label}": ${rows} rows`);
  }

  for (const pre of root.querySelectorAll("pre")) {
    if (seen(pre) && !pre.closest("[data-code-card]")) found.push(`<pre> outside a code card: ${words(pre)}`);
  }

  // innerText is what is rendered; SVG labels are read on their own. Deep dive stays closed: it holds source addresses.
  const text = [root.innerText, ...[...root.querySelectorAll("svg text")].filter(seen).map((t) => t.textContent)].join("\n");
  // A folder of this repo at the start of a word, or a script's file name. A path inside an address does not count,
  // nor does a dotted setting name such as spark.sql.sources.partitionOverwriteMode.
  const internals = /(?<![\w/.-])(?:scripts|data|results|src|sql)\/[\w*-][\w./*-]*|(?<![\w.-])[\w*-]+\.(?:py|sql|mjs)(?![\w-]|\.\w)/g;
  for (const match of new Set(text.match(internals))) found.push(`repo path or script name in text: ${match.replace(/\.$/, "")}`);

  // Same rule as scripts/check_site.py _repeats (the gate): a sentence of 6+ words shown twice in this view. Deep dive and <pre> are not read;
  // a table row is one innerText line (cells split by tab), and a sentence repeated inside one row does not count.
  const unread = [...root.querySelectorAll('[data-section="sources"], nav, pre, .sr-only, [data-sql], .sd-board-code')].map((e) => [e, e.style.display]);
  unread.forEach(([e]) => (e.style.display = "none"));
  const lines = root.innerText.split("\n");
  unread.forEach(([e, display]) => (e.style.display = display));
  const counted = new Set();
  for (const line of lines) {
    const sentences = line.split("\t").flatMap((cell) => cell.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/));
    for (const sentence of line.includes("\t") ? new Set(sentences) : sentences) {
      if ((sentence.match(/[^\W_][\w'.,:/-]*/g) ?? []).length < 6) continue;
      if (counted.has(sentence.toLowerCase())) found.push(`repeated sentence: "${sentence}"`);
      counted.add(sentence.toLowerCase());
    }
  }

  const heading = [...root.querySelectorAll("h1, h2, h3")].some((h) => h.textContent.trim() === "How this was made");
  if (heading || root.querySelector('[data-section="made"]')) found.push(`"How this was made" section`);

  // Board text as it is drawn: an SVG scales its labels with itself.
  const small = new Map();
  for (const e of root.querySelectorAll(".sd-board-deck [role=tabpanel] *, svg.sd-board-wide *, .sd-board-stacked *")) {
    if (!seen(e) || e.closest(".sr-only, title, desc, style") || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const matrix = e instanceof SVGElement ? e.getScreenCTM?.() : null;
    const px = parseFloat(getComputedStyle(e).fontSize) * (matrix ? Math.hypot(matrix.a, matrix.b) : 1);
    if (px < 8.95) small.set(words(e, 40), px);
  }
  if (small.size) {
    const [label, px] = [...small].sort((a, b) => a[1] - b[1])[0];
    found.push(`board text under 9 px: ${px.toFixed(1)} px "${label}"${small.size > 1 ? ` and ${small.size - 1} more` : ""}`);
  }
  return found;
}

async function check(browser, url, width) {
  const found = new Map(); // fault: where it was first seen
  const add = (fault, where) => found.has(fault) || found.set(fault, where);
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  let where = "page";
  page.on("console", (m) => m.type() === "error" && add(`console error: ${m.text().split("\n")[0].slice(0, 160)}`, where));
  page.on("pageerror", (error) => add(`console error: ${error.message.split("\n")[0].slice(0, 160)}`, where));
  const look = async () => {
    for (const fault of await page.evaluate(faults)) add(fault, where);
  };
  const shot = (target, file, options) => target.screenshot({ path: join(out, `${file}-${width}.png`), ...hideDevBadge, ...options });
  const open = async (address) => {
    await page.goto(address, { waitUntil: "networkidle", timeout: 240_000 });
    await page.waitForTimeout(1000);
  };

  await open(url);
  await shot(page, "page", { fullPage: true });
  await look();

  const decks = page.locator("main .sd-board-deck:visible");
  for (let d = 0; d < (await decks.count()); d++) {
    const tabs = decks.nth(d).getByRole("tab");
    for (let t = 0; t < (await tabs.count()); t++) {
      await tabs.nth(t).click();
      await page.waitForTimeout(400);
      where = `board "${(await tabs.nth(t).textContent()).trim()}"`;
      await shot(decks.nth(d), `board-${d + 1}-${t + 1}`);
      await look();
    }
  }

  // Answers opened and every choice of every picker tried, so what they hide is checked too (no shots).
  const pickers = async () => {
    const radios = page.locator('main [role=radiogroup]:not([aria-label="View"]) [role=radio]:visible:not([disabled], [aria-disabled=true])');
    for (let r = 0; r < (await radios.count()); r++) {
      const radio = radios.nth(r);
      if (!(await radio.isVisible())) continue; // a choice can take another's picker away
      where = `choice "${(await radio.textContent()).trim()}"`;
      await radio.click();
      await page.waitForTimeout(150);
      await look();
    }
  };
  where = "answers open";
  await page.evaluate(() => document.querySelectorAll('main details:not([data-section="sources"] details)').forEach((d) => (d.open = true)));
  await look();
  await pickers();

  // The stage: on a page with boards it is the second view.
  const interactive = await page.locator("main [data-board-view=interactive]").count();
  await open(interactive ? `${url}?view=interactive` : url); // fresh, so no picked choice carries over
  where = "stage";
  const controls = page.locator('main [role=group][aria-label="Step controls"]:visible');
  for (let s = 0; s < (await controls.count()); s++) {
    const next = controls.nth(s).getByRole("button", { name: /^next/i });
    // shortcut: a stage of more than 200 steps stops there.
    for (let step = 0; step < 200 && (await next.isEnabled()); step++) {
      await next.click();
      await page.waitForTimeout(100);
    }
    await page.waitForTimeout(1500);
    where = "stage, last step";
    await shot(controls.nth(s).locator("xpath=(ancestor::section | ancestor::main | ancestor::body)[last()]"), `stage-${s + 1}`);
    await look();
  }
  if (interactive) {
    await look();
    await pickers();
  }

  await page.close();
  return [...found].map(([fault, at]) => `${width} ${at}: ${fault}`);
}

if (!slug) stop("usage: node scripts/page-check.mjs <slug>   (env PORT, OUT)");
const url = await route();
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
let lines;
try {
  lines = [...(await check(browser, url, 1440)), ...(await check(browser, url, 390))];
} catch (error) {
  await browser.close();
  stop(error.message.split("\n")[0]);
}
await browser.close();
for (const line of lines) console.log(line);
console.log(`page-check: ${slug}, ${lines.length} faults, shots in ${out}`);
process.exitCode = lines.length ? 1 : 0;
