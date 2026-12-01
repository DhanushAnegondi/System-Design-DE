import { readdirSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";

// Where a concept stage's controls sit (JA-1, SA-4, FI-2) and what the phone header keeps stuck (DL-SR2).
// kafka: a tall stage and 5-line sentences; iceberg: a stage with its own view buttons; stalled flow: a short one.
const PAGES = ["kafka-partitions-offsets-groups", "iceberg-one-commit", "stalled-flow-sla-and-lag"];
const LONG = "iceberg-partition-evolution"; // the longest title but one, as the page to continue
const QUESTION = "/questions/idempotent-hourly-orders-load/"; // the same bar under the pipeline replay

const main = (page: Page) => page.getByRole("main");
const next = (page: Page) => main(page).getByRole("button", { name: /^next$/i }).first();
const sentence = (page: Page) => page.locator('[data-stage-bar] [aria-live="polite"]');
// The labels differ per page, so the walkthrough is found from its bar.
const toTop = (page: Page, block: ScrollLogicalPosition = "start") => page.locator("[data-stage-bar]").evaluate((el, at) => el.closest("section")!.scrollIntoView({ block: at }), block);
const box = async (locator: Locator) => (await locator.boundingBox())!;

async function open(page: Page, slug: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${slug.startsWith("/") ? slug : `/concepts/${slug}/`}?view=interactive`, { waitUntil: "networkidle" });
  await expect(next(page)).toBeVisible();
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  for (const slug of [...PAGES, QUESTION]) {
    test.describe(`${slug} at ${width}`, () => {
      test.use({ viewport: { width, height } });

      test("reads stage, phases, step controls, sentence from top to bottom", async ({ page }) => {
        await open(page, slug);
        await toTop(page, "end");
        const parts = [page.locator("[data-walkthrough-stage]"), main(page).getByRole("list", { name: "Phases" }), main(page).getByRole("group", { name: "Step controls" }), sentence(page)];
        const boxes = [];
        for (const part of parts) boxes.push(await box(part));
        for (let i = 1; i < boxes.length; i++) expect(boxes[i].y, `part ${i + 1} under part ${i}`).toBeGreaterThanOrEqual(boxes[i - 1].y + boxes[i - 1].height - 1);
      });

      test("keeps next and the sentence on screen while stepping, and next never drops", async ({ page }) => {
        test.setTimeout(90_000);
        await open(page, slug);
        await toTop(page);
        let last = Infinity;
        let steps = 0;
        const look = async () => {
          await expect(next(page)).toBeInViewport({ ratio: 1 });
          await expect(sentence(page)).toBeInViewport({ ratio: 1 });
          const bar = await box(page.locator("[data-stage-bar]"));
          expect(bar.y + bar.height, "the bar ends on screen").toBeLessThanOrEqual(height + 1);
          expect(bar.height, "the bar leaves most of the screen to the stage").toBeLessThanOrEqual(height * 0.33);
          const y = (await box(next(page))).y;
          expect(y, `next after step ${steps}`).toBeLessThanOrEqual(last + 1);
          last = y;
        };
        await look();
        while (steps < 40 && (await next(page).isEnabled())) {
          await next(page).click();
          steps++;
          await look();
        }
        expect(steps).toBeGreaterThan(2);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      });

      test("brings a focused control of the stage out from behind the bar", async ({ page }) => {
        await open(page, slug);
        await next(page).click();
        const found = await page.evaluate(async () => {
          const all = [...document.querySelectorAll<HTMLElement>('[data-walkthrough-stage] :is(button, a[href], [tabindex="0"]), [data-stage-phases] button')];
          const bar = document.querySelector<HTMLElement>("[data-stage-bar]")!;
          const section = bar.closest("section")!;
          const hidden: string[] = [];
          let seen = 0;
          for (const el of all) {
            if (!el.getClientRects().length || el.getBoundingClientRect().height > innerHeight / 3) continue;
            section.scrollIntoView();
            // Put the control at the bottom edge of the screen, where the bar is, then focus it.
            scrollBy(0, el.getBoundingClientRect().bottom - innerHeight + 4);
            el.blur();
            el.focus();
            await new Promise((done) => requestAnimationFrame(done));
            const at = el.getBoundingClientRect();
            const over = bar.getBoundingClientRect();
            seen++;
            if (at.bottom > over.top + 1 && at.top < over.bottom - 1) hidden.push((el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 30));
          }
          return { seen, hidden };
        });
        expect(found.seen).toBeGreaterThan(0);
        expect(found.hidden).toEqual([]);
      });
    });
  }
}

// Below the stage, the controls would ride its height: a stage that grows between steps has to keep that room.
const ALL = (readdirSync("src/app/concepts", { recursive: true }) as string[])
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => file.endsWith("/page.tsx"))
  .map((file) => file.slice(0, -"/page.tsx".length));

for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test(`no concept page moves next down while it steps at ${width}`, async ({ page }) => {
    test.setTimeout(600_000);
    await page.setViewportSize({ width, height });
    const dropped: string[] = [];
    for (const slug of [...ALL, QUESTION]) {
      await open(page, slug);
      await toTop(page);
      let last = (await box(next(page))).y;
      for (let step = 0; step < 40 && (await next(page).isEnabled()); step++) {
        await next(page).click();
        const y = (await box(next(page))).y;
        if (y > last + 1) dropped.push(`${slug} step ${step + 1}: ${Math.round(y - last)}px`);
        last = y;
      }
    }
    expect(ALL.length).toBeGreaterThan(20);
    expect(dropped).toEqual([]);
  });
}

test("a short screen does not pin the bar over the page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 420 });
  await open(page, PAGES[0]);
  expect(await page.locator("[data-stage-bar]").evaluate((el) => getComputedStyle(el).position)).toBe("static");
});

test.describe("phone header", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("sticks 76 px or less, and shows both reading titles whole", async ({ page }) => {
    await page.goto(`/concepts/${LONG}/`);
    await expect(page.getByRole("banner").getByText(/^1 of/)).toBeVisible();
    await page.goto("/concepts/modeling-method/");
    const header = page.getByRole("banner");
    const links = [header.getByRole("link", { name: /^Continue/ }), header.getByRole("link", { name: /^Next/ })];
    for (const link of links) {
      await expect(link).toBeInViewport({ ratio: 1 });
      expect((await box(link)).height).toBeGreaterThanOrEqual(24);
      const title = link.locator("span").last();
      expect(await title.evaluate((el) => el.scrollWidth - el.clientWidth), "cut sideways").toBeLessThanOrEqual(0);
      expect(await title.evaluate((el) => el.scrollHeight - el.clientHeight), "cut downwards").toBeLessThanOrEqual(1);
    }
    await expect(links[0]).toContainText("liquid clustering");
    const stuck = header.locator("[data-site-bar]");
    expect((await box(stuck)).height).toBeLessThanOrEqual(76);
    await page.evaluate(() => scrollTo(0, 900));
    expect((await box(stuck)).y).toBe(0);
    await expect(header.getByRole("button", { name: "Menu" })).toBeInViewport({ ratio: 1 });
    await expect(header.getByRole("navigation", { name: "Sections" })).toBeInViewport({ ratio: 1 });
    await expect(links[0]).not.toBeInViewport();
    await expect(header.getByText(/of \d+ read/)).not.toBeInViewport();
  });
});

// The commonest narrow phones: the site name must not wrap and push the stuck box to three lines.
for (const width of [360, 375]) {
  test(`the stuck phone header stays 76 px or less at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/concepts/modeling-method/");
    expect((await box(page.locator("[data-site-bar]"))).height).toBeLessThanOrEqual(76);
  });
}

for (const [width, tall] of [
  [1440, 64],
  [800, 136],
]) {
  test(`from a tablet up the whole header still sticks, ${tall} px or less at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/concepts/modeling-method/");
    await page.evaluate(() => scrollTo(0, 900));
    const header = page.getByRole("banner");
    expect((await box(header)).y).toBe(0);
    expect((await box(header)).height).toBeLessThanOrEqual(tall);
    await expect(header.getByText(/of \d+ read/)).toBeInViewport();
  });
}
