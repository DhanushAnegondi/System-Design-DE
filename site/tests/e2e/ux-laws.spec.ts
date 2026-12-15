import { readdirSync, readFileSync, statSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { inScope, scoped } from "./scope";

// docs/plan/14-curriculum-v3.md section 4, "UX laws as checks"; rule ids in taste/ux-laws.md.
// Every page file is a built page, except /kit (dev only, never published).
const routes = (readdirSync("src/app", { recursive: true }) as string[])
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => /(^|\/)page\.tsx$/.test(file) && !file.startsWith("kit/"))
  .map((file) => `/${file.replace(/page\.tsx$/, "")}`)
  .filter(inScope);
const topics = routes.filter((route) => /^\/(concepts|questions)\//.test(route));

/**
 * KNOWN BREAKS, reported to the user and not accepted. Each needs page text or structure rewritten.
 * The checks compare exactly, so a new or worse break fails and a fixed one must be removed from here.
 */
const DEBT = JSON.parse(readFileSync("tests/e2e/ux-laws.debt.json", "utf8")) as Record<string, Record<string, number>>;
// Route debt outside GATE_ROUTES is not owed by a batch gate; file keys (SI-2) always are.
const owed = (key: string) => Object.fromEntries(Object.entries(DEBT[key] ?? {}).filter(([k]) => !k.startsWith("/") || inScope(k)));

const CONTROLS = 'button, a[href], input, select, textarea, summary, [role=button], [role=radio], [role=tab], [role=switch], [role=menuitemradio], [tabindex="0"]';

async function open(page: Page, path: string) {
  const response = await page.goto(path, { waitUntil: "networkidle" });
  expect(response?.status(), path).toBe(200);
  await expect(page.getByRole("main")).toBeVisible();
}

/** FI-1: visible controls under 24 x 24. WCAG 2.5.8 exempts a link inside a sentence. */
function targets(page: Page) {
  return page.evaluate((selector) => {
    const small: string[] = [];
    const drawn: string[] = []; // files inside a stage drawing, owed separately
    let seen = 0;
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      if (el.closest("nextjs-portal, .react-flow__attribution") || !el.getClientRects().length || getComputedStyle(el).visibility === "hidden") continue;
      const inSentence = el.tagName === "A" && getComputedStyle(el).display === "inline" && el.parentElement!.textContent!.trim() !== el.textContent!.trim();
      if (inSentence) continue;
      const skip = el.classList.contains("sr-only"); // the skip link is only a target once focused
      if (skip) el.focus();
      const { width, height } = el.getBoundingClientRect();
      if (skip) el.blur();
      seen++;
      if (width < 23.5 || height < 23.5) (el.hasAttribute("data-path") ? drawn : small).push(`${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30)}" ${Math.round(width)}x${Math.round(height)}`);
    }
    return { seen, small, drawn };
  }, CONTROLS);
}

/** SA-3: part-transparent elements. 0.75 and up is a tint (3D faces, link lines), not a dim. */
function dims(page: Page) {
  return page.locator("main *").evaluateAll((all) =>
    all.flatMap((el) => {
      if (!el.getClientRects().length || el.closest(".react-flow__attribution, :disabled")) return [];
      const opacity = Number(getComputedStyle(el).opacity);
      return opacity > 0 && opacity < 0.75 ? [{ opacity, what: `${el.tagName} ${el.getAttribute("class")?.slice(0, 40) ?? ""}` }] : [];
    }),
  );
}

/** One walk through a page's interactive view, shared by the rules that need every step. */
type Walk = { steps: number; lines: number; small: string[]; drawn: number; targets: number; dims: { opacity: number; what: string }[] };
const walks = new Map<string, Walk>();

async function walk(page: Page, route: string, width: number) {
  const key = `${route} ${width}`;
  const done = walks.get(key);
  if (done) return done;
  const out: Walk = { steps: 0, lines: 0, small: [], drawn: 0, targets: 0, dims: [] };
  const drawn = new Set<string>();
  const small = new Set<string>();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, `${route}?view=interactive`);
  const next = page.getByRole("main").getByRole("button", { name: /^next/i }).first();
  await expect(next).toBeVisible();
  const look = async () => {
    await page.waitForTimeout(300); // short colour and opacity transitions
    const seen = await targets(page);
    out.targets += seen.seen;
    seen.small.forEach((s) => small.add(s));
    seen.drawn.forEach((s) => drawn.add(s));
    out.dims.push(...(await dims(page)));
    // The read-out: the live step sentence a concept shows, or the question's status line.
    const lines = await page.locator("main [aria-live] p, main p[role=status]").evaluateAll((all) =>
      all.map((p) => {
        const range = document.createRange();
        range.selectNodeContents(p);
        const tops = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 4).map((r) => Math.round(r.top / 6));
        return p.closest("[hidden]") || !p.getClientRects().length ? 0 : new Set(tops).size;
      }),
    );
    out.lines = Math.max(out.lines, ...lines);
  };
  await look();
  while (out.steps < 40 && (await next.isEnabled())) {
    await next.click();
    out.steps++;
    await look();
    if (await page.getByRole("main").getByRole("button", { name: /^replay/i }).count()) break;
  }
  out.small = [...small];
  out.drawn = drawn.size;
  walks.set(key, out);
  return out;
}

/** The step the player says it is on, and that step's caption: the player's line, not a stage's own. */
const status = (page: Page) => page.locator('main ol[aria-label="Phases"] + p[role=status]').first().textContent();

for (const width of [1440, 390]) {
  test.describe(`at ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });
    test.beforeEach(() => test.setTimeout(600_000));

    test("SA-1 nothing moves at rest", async ({ page }) => {
      await page.addInitScript(() => {
        const w = window as unknown as { __raf: number };
        w.__raf = 0;
        const real = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (run) => (w.__raf++, real(run));
      });
      const bad: string[] = [];
      for (const route of routes) {
        await open(page, route);
        await page.waitForTimeout(1500); // load-time layout frames
        const { counts, raf, running } = await page.evaluate(async () => {
          const w = window as unknown as { __raf: number };
          const before = w.__raf;
          requestAnimationFrame(() => {});
          const counts = w.__raf === before + 1;
          const start = w.__raf;
          await new Promise((resolve) => setTimeout(resolve, 2000));
          return { counts, raf: w.__raf - start, running: document.getAnimations().filter((a) => a.playState === "running").length };
        });
        expect(counts, "the frame counter is installed").toBe(true);
        if (raf || running) bad.push(`${route}: ${raf} frames, ${running} animations`);
      }
      expect(bad).toEqual([]);
    });

    test("SA-3 a dimmed part sits between .25 and .3", async ({ page }) => {
      const bad = new Set<string>();
      let found = 0;
      const judge = (route: string, seen: { opacity: number; what: string }[]) => {
        found += seen.length;
        for (const d of seen) if (d.opacity < 0.249 || d.opacity > 0.301) bad.add(`${route}: ${d.opacity} on ${d.what}`);
      };
      for (const route of topics) judge(route, (await walk(page, route, width)).dims);
      // The schema explorer dims on a lens choice, not on a step.
      let lensed = 0;
      for (const route of topics) {
        await open(page, route);
        const explorer = page.locator("[data-lazy-tool]").first(); // loads when scrolled near
        if (!(await explorer.count()) || width < 700) continue;
        await explorer.scrollIntoViewIfNeeded();
        const lens = page.locator(".sx-lenswrap > button").first();
        await lens.scrollIntoViewIfNeeded();
        await lens.click();
        await page.getByRole("menuitemradio").nth(1).click();
        await page.waitForTimeout(600);
        const seen = await dims(page);
        lensed += seen.length;
        judge(route, seen);
      }
      if (width >= 700 && !scoped) expect(lensed, "the lens dimmed something").toBeGreaterThan(0);
      if (!scoped) expect(found, "dimmed parts found").toBeGreaterThan(0);
      expect([...bad]).toEqual([]);
    });

    test("HI-1 HI-2 few choices, and a stage loads on step 0, paused", async ({ page }) => {
      const bad: string[] = [];
      let groups = 0;
      for (const route of topics) {
        await open(page, `${route}?view=interactive`);
        const main = page.getByRole("main");
        await expect(main.getByRole("button", { name: /^play/i }).first()).toBeVisible();
        if (new URL(page.url()).hash) bad.push(`${route}: loads with ${new URL(page.url()).hash}`);
        if (await main.locator("[aria-current=step]").count()) bad.push(`${route}: a phase is already current`);
        if (await main.getByRole("button", { name: /^pause/i }).count()) bad.push(`${route}: loads playing`);
        // Verbs are the stage's own buttons. Segmented choices and drawn objects are not verbs.
        const verbs = await main.locator("[data-walkthrough-stage] button:visible:not([role=radio]):not([role=tab])").count();
        if (verbs > 3) bad.push(`${route}: ${verbs} verbs`);
        // HI-1 exempts an ordered scale (DL-14): here, a row of version numbers.
        const sizes = await main.locator("[role=radiogroup]:visible").evaluateAll((all) =>
          all.map((g) => {
            const radios = [...g.querySelectorAll("[role=radio]")];
            return radios.every((r) => /^v\d+$/.test(r.textContent!.trim())) ? 0 : radios.length;
          }),
        );
        groups += sizes.length;
        if (sizes.some((n) => n > 3)) bad.push(`${route}: segmented control of ${Math.max(...sizes)}`);
      }
      expect(groups, "segmented controls found").toBeGreaterThan(0);
      expect(bad).toEqual([]);
    });

    test("HI-4 at most 7 h2 on a page", async ({ page }) => {
      const over: Record<string, number> = {};
      let found = 0;
      for (const route of routes) {
        await open(page, route);
        const n = await page.locator("main h2:visible").count();
        found += n;
        if (n > 7) over[route] = n;
      }
      expect(found, "h2 found").toBeGreaterThan(0);
      expect(over).toEqual(owed("HI-4"));
    });

    test("MI-1 at most 5 rows in a table of example data", async ({ page }) => {
      const over: Record<string, number> = {};
      let found = 0;
      for (const route of routes) {
        await open(page, route);
        // A size estimate is a calculation, one quantity a row; it holds no example data.
        // The estimate's name is its caption (TableCard), not an aria-label.
        const rows = await page.locator("main table").evaluateAll((tables) =>
          tables.filter((t) => !(t.getAttribute("aria-label") ?? (t as HTMLTableElement).caption?.textContent ?? "").startsWith("Size estimate")).map((t) => t.querySelectorAll("tbody tr").length),
        );
        found += rows.length;
        const n = rows.filter((r) => r > 5).length;
        if (n) over[route] = n;
      }
      expect(found, "tables found").toBeGreaterThan(0);
      expect(over).toEqual(owed("MI-1"));
    });

    test("MI-3 the read-out is at most 3 lines", async ({ page }) => {
      const over: Record<string, number> = {};
      for (const route of topics) {
        const { lines, steps } = await walk(page, route, width);
        expect(steps, `${route}: steps walked`).toBeGreaterThan(0);
        expect(lines, `${route}: read-out found`).toBeGreaterThan(0);
        if (lines > 3) over[route] = lines;
      }
      expect(over).toEqual(owed(`MI-3 ${width}`));
    });

    test("FI-1 every control's hit box is at least 24 x 24", async ({ page }) => {
      const bad: string[] = [];
      for (const route of routes) {
        await open(page, route);
        const seen = await targets(page);
        expect(seen.seen, `${route}: controls found`).toBeGreaterThan(0);
        bad.push(...seen.small.map((s) => `${route} ${s}`));
      }
      const drawn: Record<string, number> = {};
      for (const route of topics) {
        const seen = await walk(page, route, width);
        if (seen.drawn) drawn[route] = seen.drawn;
        expect(seen.targets, `${route}: stage controls found`).toBeGreaterThan(0);
        bad.push(...seen.small.map((s) => `${route} (stepping) ${s}`));
      }
      expect([...new Set(bad)]).toEqual([]);
      expect(drawn).toEqual(owed(`FI-1 drawn ${width}`));
    });

    test("SP-2 PE-2 Practice is the last section, then previous and next", async ({ page }) => {
      const bad: string[] = [];
      const trailing: Record<string, number> = {}; // headings between Practice and page navigation
      for (const route of topics) {
        await open(page, route);
        const order = await page.evaluate(() => {
          const practice = document.querySelector('main [data-section="practice"]');
          const nav = document.querySelector('main nav[aria-label="Page navigation"]');
          if (!practice || !nav) return null;
          const between = [...document.querySelectorAll("main [data-section], main h2, main h3")].filter(
            (el) => !practice.contains(el) && practice.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING && el.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING,
          );
          return {
            after: Boolean(practice.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING),
            between: between.map((el) => el.getAttribute("data-section") ?? el.textContent),
          };
        });
        expect(order, `${route}: practice and page navigation found`).not.toBeNull();
        const extra = order!.between.filter((name) => name !== "Method and limits");
        if (order!.between.length > extra.length) trailing[route] = 1;
        if (!order!.after || extra.length) bad.push(`${route}: ${extra.join(", ") || "nav before practice"}`);
      }
      expect(bad).toEqual([]);
      expect(trailing).toEqual(owed("SP-2"));
    });

    test("SP-4 each section opens with one sentence", async ({ page }) => {
      const over: Record<string, number> = {};
      let found = 0;
      for (const route of routes) {
        await open(page, route);
        // The first paragraph between an h2 and the next one; a section that opens on a list has none to judge.
        const counts = await page.evaluate(() => {
          const marks = [...document.querySelectorAll<HTMLElement>("main h2, main p")].filter((el) => el.getClientRects().length);
          return marks.flatMap((el, i) =>
            el.tagName === "H2" && marks[i + 1]?.tagName === "P"
              ? [[...new Intl.Segmenter("en", { granularity: "sentence" }).segment(marks[i + 1].textContent!.trim())].length]
              : [],
          );
        });
        found += counts.length;
        const n = counts.filter((c) => c > 1).length;
        if (n) over[route] = n;
      }
      expect(found, "section openings found").toBeGreaterThan(0);
      expect(over).toEqual(owed("SP-4"));
    });

    test("ZE-1 the step is in the URL and survives a reload", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const route of topics) {
        await open(page, `${route}?view=interactive`);
        const next = page.getByRole("main").getByRole("button", { name: /^next/i }).first();
        await next.click();
        await next.click();
        await expect.poll(() => status(page), { message: route }).toMatch(/^step 2 of \d+/);
        const url = page.url();
        expect(url, route).toMatch(/#\w+=1$/);
        await page.reload({ waitUntil: "networkidle" });
        await expect.poll(() => status(page), { message: `${route} after reload` }).toMatch(/^step 2 of \d+/);
      }
    });

    test("ZE-2 no streak or completion meter", async ({ page }) => {
      // A custom meter: a clipping track with a child sized in percent. Only the header's reading track may be one.
      const strayTracks = () =>
        page.evaluate(() => {
          const allowed = document.querySelector("header [data-reading-track]");
          return [...document.querySelectorAll<HTMLElement>('body [style*="width"]')].filter(
            (el) => el.style.width.endsWith("%") && getComputedStyle(el.parentElement!).overflow === "hidden" && el.parentElement !== allowed,
          ).length;
        });
      const bad: string[] = [];
      let headers = 0;
      for (const route of routes) {
        await open(page, route);
        // Exception, the user's words ("continue reading" and progress): the header's reading bar may say
        // "N of M read" and draw one track. Nothing else, and nowhere else (taste/decision-log.md DL-UXL1).
        const counts = await page.locator("header [data-reading-count]").allInnerTexts();
        expect(counts.length, `${route}: at most the one reading count`).toBeLessThanOrEqual(1);
        headers += counts.length;
        const text = await page.locator("body").innerText();
        expect(text.length, `${route}: text found`).toBeGreaterThan(0);
        const rest = counts.length ? text.replace(counts[0], "") : text;
        const words = rest.match(/streak|\d+ of \d+ (read|done|complete)|\d+% (complete|done|read)|keep it up|well done/gi);
        if (words) bad.push(`${route}: ${words.join(", ")}`);
        const meters = await page.locator("progress, meter, [role=progressbar], [role=meter]").count();
        if (meters) bad.push(`${route}: ${meters} meter elements`);
        const tracks = await strayTracks();
        if (tracks) bad.push(`${route}: ${tracks} unauthorised tracks`);
      }
      expect(headers, "the excepted reading count is on screen").toBeGreaterThan(0);
      expect(bad).toEqual([]);
      // Negative case: a copy of the allowed track, in the page or in the header, is caught.
      await open(page, routes[0]);
      const before = await strayTracks();
      await page.evaluate(() => {
        const track = document.querySelector("header [data-reading-track]")!;
        document.querySelector("main")!.append(track.cloneNode(true));
        track.after(track.cloneNode(true));
      });
      expect((await strayTracks()) - before, "planted tracks are caught").toBe(2);
    });

    test("PA-2 no countdown", async ({ page }) => {
      for (const route of routes) {
        await open(page, route);
        const text = await page.locator("body").innerText();
        expect(text.length, `${route}: text found`).toBeGreaterThan(0);
        expect(text.match(/time (left|remaining)|\d+:\d\d (left|remaining)|countdown|hurry/gi), route).toBeNull();
        expect(await page.locator("[role=timer]").count(), route).toBe(0);
      }
    });

    test("PA-3 autoplay holds a step for its reading time, then advances", async ({ page }) => {
      // Exception, the user's words ("very smooth no rushed"): a caption longer than 48 characters gets 25 ms a
      // character in place of the flat 1200 ms (taste/decision-log.md DL-UXL2). Under reduced motion there is no
      // move, so the wait is the reading time alone. tests/component/autoplay-dwell.test.tsx adds the move.
      await page.clock.install();
      const at = (n: number) => expect.poll(() => status(page), { timeout: 5000 }).toMatch(new RegExp(`^step ${n} of`));
      const read = async () => Math.max(1200, (await status(page))!.replace(/^step \d+ of \d+:\s*/, "").length * 25);
      const start = async (route: string, reducedMotion: "reduce" | "no-preference") => {
        await page.emulateMedia({ reducedMotion });
        await open(page, `${route}?view=interactive`);
        const play = page.getByRole("main").getByRole("button", { name: /^play/i }).first();
        await expect(play).toBeVisible();
        await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 60_000);
        await play.click();
        await at(1);
      };
      for (const route of topics) {
        await start(route, "reduce");
        // Steps 1 and 2, where a next step exists: a stage may have only two.
        const total = Number((await status(page))!.match(/^step \d+ of (\d+)/)![1]);
        expect(total, `${route}: steps to advance through`).toBeGreaterThan(1);
        for (const step of [1, 2].filter((s) => s < total)) {
          const ms = await read();
          // A later step may start up to 100 ms before the clock stops, so the margin is wider than that.
          await page.clock.runFor(ms - 300);
          expect(await status(page), `${route}: step ${step} held for ${ms} ms`).toMatch(new RegExp(`^step ${step} of`));
          await page.clock.runFor(400);
          await at(step + 1);
        }
        await page.clock.resume();
        // With motion the move comes on top; no move here runs past 8 s.
        await start(route, "no-preference");
        const ms = await read();
        await page.clock.runFor(ms - 100);
        expect(await status(page), `${route}: moving step 1 held for its ${ms} ms reading time`).toMatch(/^step 1 of/);
        await page.clock.runFor(8100);
        await expect.poll(() => status(page), { message: `${route}: moving step 1 has advanced`, timeout: 5000 }).not.toMatch(/^step 1 of/);
        await page.clock.resume();
      }
    });

    test("R1 sources only in the deep-dive panel", async ({ page }) => {
      // Exception: the colophon's list may link these three, the licence attribution of third-party components (DL-UXL3).
      const CREDITS = ["https://skiper-ui.com/", "https://motion-primitives.com/", "https://bklit.com/"];
      // Links by resolved origin, so a protocol-relative one counts too.
      const outside = (route: string) =>
        page.locator('main a[href]:not([data-section="sources"] details a)').evaluateAll(
          (links, credits) =>
            (links as HTMLAnchorElement[])
              .filter((a) => /^https?:$/.test(a.protocol) && a.origin !== location.origin && !(credits.includes(a.href) && a.closest("li")))
              .map((a) => a.href),
          route === "/colophon/" ? CREDITS : [],
        );
      const bad: string[] = [];
      for (const route of routes) {
        await open(page, route);
        const external = await outside(route);
        const cites = await page.locator('main sup, main a[aria-label^="source"]').count();
        if (external.length || cites) bad.push(`${route}: external links ${external.join(" ")}, ${cites} citation marks`);
        expect(await page.locator("main a[href]").count(), `${route}: links found`).toBeGreaterThan(0);
        if (topics.includes(route)) expect(await page.locator('main [data-section="sources"] details a[href^="http"]').count(), `${route}: deep dive links found`).toBeGreaterThan(0);
      }
      expect(bad).toEqual([]);
      // Negative case: a protocol-relative link and another path on a credited origin are both caught in the list.
      await open(page, "/colophon/");
      await page.evaluate(() => document.querySelector("main li")!.insertAdjacentHTML("beforeend", '<a href="//example.org/docs">x</a><a href="https://skiper-ui.com/unrequested">y</a>'));
      expect(await outside("/colophon/")).toEqual(["http://example.org/docs", "https://skiper-ui.com/unrequested"]);
    });
  });
}

// SI-2 is a lint over a mark registry, not a page check: one mark, one meaning.
// A dashed line means "not live". The one other approved mark is the dashed outline of a titled group on a tiers board
// (AD-1; components/preview/arch-map.tsx). A scheduled call on a production board is a solid line with an open ring at
// its start (checked by tests/component/arch-map.test.tsx).
const DASHED: Record<string, string> = {
  "components/preview/arch-map.tsx": "tier group",
  "components/boards/primitives.tsx": "not live",
  "components/home/course-map.css": "not live",
  "components/nav/branched-menu.tsx": "draw-on animation, no dash shown",
  "components/proto/delta/delta-block/flat.tsx": "not live",
  "components/proto/delta/delta-block/solid.tsx": "not live",
  "components/proto/iceberg/iceberg-block/box.tsx": "not live",
  "components/proto/iceberg/iceberg-block/scene.tsx": "not live",
  "components/proto/iceberg/iceberg-block/stage.tsx": "not live",
  "components/stages/enrichment-joins/stage.tsx": "not live",
  "components/stages/errors-and-replay/stage.tsx": "not live",
  "components/stages/iceberg-one-commit/boards.tsx": "not live",
  "components/stages/idempotency-keys/stage.tsx": "not live",
  "components/stages/interview-method/stage.tsx": "not live",
  "components/stages/kafka-partitions-offsets-groups/stage.tsx": "not live",
  "components/stages/overwrite-partition-or-table/stage.tsx": "not live",
  "components/stages/transactional-writes/stage.tsx": "not live",
  "diagrams/architecture/render.tsx": "not live",
};

test("SI-2 a dashed stroke has one meaning, and every use is registered", () => {
  const used = (readdirSync("src", { recursive: true }) as string[])
    .map((file) => file.replaceAll("\\", "/"))
    // components/charts is a vendored chart library; its grid dashes are axis furniture.
    .filter((file) => /\.(tsx|css)$/.test(file) && !file.startsWith("components/charts/") && statSync(`src/${file}`).isFile())
    .filter((file) => /strokeDasharray|stroke-dasharray|border-dashed|border(-\w+)?:[^;]*dashed/.test(readFileSync(`src/${file}`, "utf8")));
  expect(used.length, "dashed marks found").toBeGreaterThan(0);
  expect(used.filter((file) => !(file in DASHED)), "unregistered dashed mark").toEqual([]);
  const meanings = used.map((file) => DASHED[file]).filter((m) => m && !m.startsWith("draw-on"));
  const other = used.filter((file) => DASHED[file] && DASHED[file] !== "not live" && DASHED[file] !== "tier group" && !DASHED[file].startsWith("draw-on"));
  expect(new Set(meanings).size, "meanings found").toBeGreaterThan(0);
  expect(Object.fromEntries(other.map((file) => [file, 1]))).toEqual(owed("SI-2"));
});
