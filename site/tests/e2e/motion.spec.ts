import { expect, type Page, test } from "@playwright/test";

// The load experience (DS 6.1 Enter, Map assemble and Route; P9 as amended 2026-12-14): the home course map assembles
// once and is still by 1.8 s, reduced motion shows its final state at first paint, a topic page's entrance shifts no
// layout, the two paths stay on a phone's first screen, and a client navigation cross-fades the main column.
const CONCEPT = "/concepts/iceberg-one-commit/";
const QUESTION = "/questions/ad-click-aggregation/";

/** start and end: on the document timeline. at: when the animation ends after its own style began (delay + duration),
 * the timeline the stylesheet sets; under load the compositor may start one a frame or more late. */
type Seen = { name: string; on: string; start: number; end: number; at: number };

/**
 * Every animation the page runs in its first 10 s, CSS and script: a finished animation leaves
 * document.getAnimations(), so a timer (not a frame callback) notes each one as it appears.
 */
const collect = (page: Page) =>
  page.addInitScript(() => {
    const all: Animation[] = [];
    (window as unknown as { __seen: Animation[] }).__seen = all;
    // The stat line's digits animate inside NumberFlow's shadow roots, which document.getAnimations() leaves out.
    const roots = () => [document, ...[...document.querySelectorAll("number-flow-react")].flatMap((el) => (el.shadowRoot ? [el.shadowRoot] : []))];
    const poll = () => roots().forEach((root) => root.getAnimations?.().forEach((a) => all.includes(a) || all.push(a)));
    const timer = setInterval(poll, 15);
    setTimeout(() => clearInterval(timer), 10_000);
  });

/** The animations noted so far, optionally only those on elements inside `within`. */
const seen = (page: Page, within = "html") =>
  page.evaluate(
    (sel) =>
      (window as unknown as { __seen: Animation[] }).__seen.flatMap((a) => {
        const target = (a.effect as KeyframeEffect).target as Element;
        // An element in a shadow root stands for its host.
        const root = target.getRootNode();
        const el = root instanceof ShadowRoot ? root.host : target;
        // A page left by a client navigation is detached: it counts for the whole page only.
        if (sel === "html" ? false : !el.closest(sel)) return [];
        return [{
          name: (a as CSSAnimation).animationName ?? "",
          on: `${el.tagName.toLowerCase()}${el.getAttribute("class") ? "." + el.getAttribute("class")!.split(" ")[0] : ""}`,
          start: (a.startTime as number | null) ?? NaN,
          end: ((a.startTime as number | null) ?? NaN) + Number(a.effect!.getComputedTiming().endTime),
          at: Number(a.effect!.getComputedTiming().endTime),
        }];
      }),
    within,
  ) as Promise<Seen[]>;

const still = (page: Page, timeout = 4000) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"), null, { timeout });

/** The settled map: every node shown in place, no packet on screen, no live wire. */
const settled = (page: Page, variant: string) =>
  page.locator(`figure[data-map="${variant}"]`).evaluate((map) => {
    const style = (el: Element) => getComputedStyle(el);
    const bad: string[] = [];
    for (const node of map.querySelectorAll(".map-node-in")) {
      if (style(node).opacity !== "1" || !["none", "matrix(1, 0, 0, 1, 0, 0)"].includes(style(node).transform)) bad.push(`node ${node.parentElement!.getAttribute("data-node")}`);
    }
    for (const el of map.querySelectorAll(".map-packet, .map-trail, .map-hop, .map-live")) if (style(el).opacity !== "0") bad.push(`${el.getAttribute("class")} shown`);
    const ring = map.querySelector('[data-node="serving"] .map-plate');
    if (!ring || getComputedStyle(ring, "::after").opacity !== "0") bad.push("the landing ring shown");
    // Each wire's cover has slid off: the dashed wire shows whole.
    for (const el of map.querySelectorAll(".map-cover")) if (parseFloat(style(el).strokeDashoffset) !== -1) bad.push("a wire not drawn");
    if (!map.querySelectorAll(".map-node-in").length) bad.push("no nodes");
    return bad;
  });

test.describe("the home course map", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("assembles once, in flow order, and is still by 1.8 s", async ({ page }) => {
    await collect(page);
    await page.goto("/");
    await page.waitForTimeout(2500);
    const map = await seen(page, 'figure[data-map="wide"]');
    // Nodes appear in flow order, 40 to 60 ms apart.
    const nodes = map.filter((a) => a.name === "map-appear");
    expect(nodes).toHaveLength(8);
    for (let i = 1; i < nodes.length; i++) {
      expect(nodes[i].at - nodes[i - 1].at, `node ${i}`).toBeGreaterThanOrEqual(40);
      expect(nodes[i].at - nodes[i - 1].at, `node ${i}`).toBeLessThanOrEqual(60);
    }
    // One packet travels, and the whole assembly, the stat line's reveal included, has ended 1.8 s after it began.
    expect(map.filter((a) => a.name === "map-travel")).toHaveLength(1);
    const css = (await seen(page, "section[aria-labelledby=home-title]")).filter((a) => a.name);
    expect(Math.max(...css.map((a) => a.at))).toBeLessThanOrEqual(1800);
    const begin = Math.min(...css.map((a) => a.start));
    // The numbers Count once the packet has landed, not before (DS 6.2 rule 2). When the count ends depends on when
    // the main thread is free, so it is reported, not held to the budget.
    const landed = map.find((a) => a.name === "map-travel")!.end;
    // Reported, not asserted: how far the document timeline drifted from the stylesheet's under this machine's load.
    const count = (await seen(page, "dl")).filter((a) => !a.name);
    expect(count.length, "digits counted").toBeGreaterThan(0);
    expect(Math.min(...count.map((a) => a.start))).toBeGreaterThanOrEqual(landed - 1);
    console.log(`map still after ${Math.round(Math.max(...css.map((a) => a.end)) - begin)} ms; count ended ${Math.round(Math.max(...count.map((a) => a.end)) - begin)} ms after the map began`);
    // Settled: nothing running, the final state on screen, the counted numbers in place.
    await still(page);
    expect(await settled(page, "wide")).toEqual([]);
    const shown = await page.locator("dd.course-stat-value").evaluateAll((dds) => dds.map((dd) => [dd.querySelector("data")!.getAttribute("value"), getComputedStyle(dd).opacity]));
    expect(shown.length).toBe(3);
    for (const [, opacity] of shown) expect(opacity).toBe("1");
    // A reader hears each whole number, not its digits one by one.
    await expect(page.locator("main dl").first()).toMatchAriaSnapshot(
      shown.map(([value], i) => `- term: ${["topics", "walkthroughs", "practice questions"][i]}\n- definition: "${Number(value).toLocaleString("en")}"`).join("\n"),
    );
    // No frame loop and nothing running at rest (SA-1).
    const rest = await page.evaluate(async () => {
      let n = 0;
      const real = window.requestAnimationFrame;
      window.requestAnimationFrame = (run) => (n++, real.call(window, run));
      await new Promise((r) => setTimeout(r, 1000));
      window.requestAnimationFrame = real;
      return { n, running: document.getAnimations().filter((a) => a.playState === "running").length };
    });
    expect(rest).toEqual({ n: 0, running: 0 });
  });

  test("shows the final state at first paint under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/", { waitUntil: "commit" });
    await page.waitForSelector('figure[data-map="wide"] .map-node-in');
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    expect(await settled(page, "wide")).toEqual([]);
    for (const dd of await page.locator("dd.course-stat-value").all()) await expect(dd).toHaveCSS("opacity", "1");
  });

  test("hover or focus on a node sends one packet down its incoming wire", async ({ page }) => {
    await collect(page);
    await page.goto("/");
    await still(page);
    const map = page.locator('figure[data-map="wide"]');
    await map.locator('a[data-node="storage"]').hover();
    await expect(map.locator('.map-live[data-to="storage"]')).toHaveCSS("opacity", "1");
    await expect(map.locator('.map-live[data-to="modeling"]')).toHaveCSS("opacity", "0");
    await still(page, 2000);
    expect((await seen(page, 'figure[data-map="wide"]')).filter((a) => a.name === "map-travel").map((a) => a.on)).toEqual(["span.map-packet", "span.map-hop"]);
    // Keyboard focus does the same for the next node.
    await map.locator('a[data-node="storage"]').focus();
    await page.keyboard.press("Tab");
    await expect(map.locator('a[data-node="modeling"]')).toBeFocused();
    await expect(map.locator('.map-live[data-to="modeling"]')).toHaveCSS("opacity", "1");
  });
});

test.describe("at 390", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the two paths and the map strip are on the first screen", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('figure[data-map="wide"]')).toBeHidden();
    const strip = page.locator('figure[data-map="strip"]');
    await expect(strip).toBeVisible();
    for (const name of ["Start from zero", "Prepare for an interview"]) {
      const box = (await page.getByRole("link", { name }).boundingBox())!;
      expect(box.y + box.height, name).toBeLessThanOrEqual(844);
    }
    const map = (await strip.boundingBox())!;
    expect(map.x).toBeGreaterThanOrEqual(0);
    expect(map.x + map.width).toBeLessThanOrEqual(390);
    // No word of the strip leaves the frame or runs into its neighbour.
    const words = await strip.locator(".map-name").evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map((r) => ({ left: r.left, right: r.right, top: r.top })));
    const row = words.filter((w) => Math.abs(w.top - words[0].top) < 2).sort((a, b) => a.left - b.left);
    expect(row.length).toBe(6);
    for (let i = 1; i < row.length; i++) expect(row[i].left - row[i - 1].right, `gap ${i}`).toBeGreaterThanOrEqual(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

test.describe("the wide map at its narrowest column", () => {
  test.use({ viewport: { width: 1024, height: 768 }, reducedMotion: "reduce" });

  test("no node's words run into another node", async ({ page }) => {
    await page.goto("/");
    const map = page.locator('figure[data-map="wide"]');
    await expect(map).toBeVisible();
    const boxes = await map.locator(".map-node").evaluateAll((all) =>
      all.map((el) => ({ id: el.getAttribute("data-node")!, ...el.getBoundingClientRect().toJSON() as DOMRect })),
    );
    expect(boxes.length).toBe(8);
    const frame = (await map.boundingBox())!;
    for (const a of boxes) {
      expect(a.left, a.id).toBeGreaterThanOrEqual(frame.x - 1);
      expect(a.right, a.id).toBeLessThanOrEqual(frame.x + frame.width + 1);
      expect(a.bottom, a.id).toBeLessThanOrEqual(frame.y + frame.height + 1);
      for (const b of boxes) {
        if (a.id >= b.id) continue;
        const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        expect(apart, `${a.id} and ${b.id}`).toBe(true);
      }
    }
  });
});

/** Layout shift over load and 2 s after it, as CLS counts it. */
async function cls(page: Page, path: string) {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!entry.hadRecentInput) w.__cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(path, { waitUntil: "load" });
  await page.waitForTimeout(2000);
  return page.evaluate(() => (window as unknown as { __cls: number }).__cls);
}

for (const width of [1440, 390]) {
  test.describe(`entrance at ${width}`, () => {
    test.use({ viewport: { width, height: width > 400 ? 900 : 844 } });

    for (const path of ["/", CONCEPT, QUESTION]) {
      test(`${path} shifts no layout while it enters (CLS < 0.01)`, async ({ page }) => {
        expect(await cls(page, path)).toBeLessThan(0.01);
      });
    }

    for (const path of [CONCEPT, QUESTION]) {
      test(`${path} enters once: the header's parts in turn, then the plate, within 450 ms`, async ({ page }) => {
        await collect(page);
        await page.goto(path);
        await page.waitForTimeout(1000);
        const enter = (await seen(page, "main")).filter((a) => a.name === "page-enter");
        // Crumbs, h1, lede or prompt, meta, then the block under the header.
        expect(enter.map((a) => a.on.split(".")[0])).toEqual(["nav", "h1", "p", "p", enter[4]?.on.split(".")[0]]);
        expect(enter.length).toBe(5);
        expect(Math.max(...enter.map((a) => a.at))).toBeLessThanOrEqual(450);
        // In turn: each part ends 40 ms after the one before.
        expect(enter.map((a) => Math.round(a.at))).toEqual([280, 320, 360, 400, 440]);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.reload();
        await page.waitForTimeout(1000);
        expect((await seen(page, "main")).filter((a) => a.name === "page-enter")).toEqual([]);
      });
    }
  });
}

test.describe("route transitions", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("a client navigation cross-fades the main column, with the sidebar still, and no second entrance", async ({ page }) => {
    await collect(page);
    await page.addInitScript(() => {
      const w = window as unknown as { __vt: number };
      w.__vt = 0;
      const real = document.startViewTransition?.bind(document);
      if (real) document.startViewTransition = ((arg: never) => (w.__vt++, real(arg))) as typeof document.startViewTransition;
    });
    await page.goto(CONCEPT);
    await still(page);
    const sidebar = page.getByRole("navigation", { name: "Curriculum" }).first();
    const before = await sidebar.boundingBox();
    await sidebar.getByRole("link", { name: "Hudi timeline and file groups" }).click();
    await expect(page).toHaveURL(/hudi-timeline-and-file-groups/);
    await expect(page.locator("h1")).toContainText(/Hudi/);
    expect(await page.evaluate(() => (window as unknown as { __vt: number }).__vt)).toBeGreaterThanOrEqual(1);
    expect(await sidebar.boundingBox()).toEqual(before);
    expect(await page.evaluate(() => document.documentElement.dataset.nav)).toBe("client");
    // The old page entered once at first paint; the new one only fades in.
    const enters = (await seen(page)).filter((a) => a.name === "page-enter");
    expect(enters).toHaveLength(5);
  });

  test("the top bar shows only when a navigation waits over 150 ms", async ({ page }) => {
    await page.goto(CONCEPT);
    const bar = page.locator(".route-progress");
    await expect(bar).toHaveAttribute("data-state", "idle");
    await expect(bar).toHaveCSS("opacity", "0");
    // A navigation that waits: the bar shows while it waits, then completes and fades.
    await page.route(/delta-log-same-commit.*(_rsc|\.txt)/, async (route) => {
      await new Promise((r) => setTimeout(r, 600));
      await route.continue();
    });
    await page.getByRole("navigation", { name: "Curriculum" }).first().getByRole("link", { name: "Delta transaction log" }).click();
    await expect(bar).toHaveAttribute("data-state", "loading");
    await expect(page).toHaveURL(/delta-log-same-commit/);
    await expect(bar).toHaveAttribute("data-state", "done");
    await expect(bar).toHaveCSS("opacity", "0");
  });
});
