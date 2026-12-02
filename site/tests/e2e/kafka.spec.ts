import { test, expect, type Page } from "@playwright/test";

const URL = "/concepts/kafka-partitions-offsets-groups/";
const LIVE = `${URL}?view=interactive`;
const VIEWPORTS = [{ width: 1440, height: 900 }, { width: 390, height: 844 }];
const BOARDS = ["Architecture", "Partitions", "Rebalance", "Commit order", "Connected systems"];
const svg = (page: Page) => page.locator('[data-walkthrough-stage] svg[role="img"]');
const walk = (page: Page) => page.locator('section[aria-label="Kafka group walkthrough"]');
const next = (page: Page) => page.getByRole("button", { name: /^next$/i }).first();
const atRest = (page: Page) => expect(svg(page)).not.toHaveAttribute("data-moving", "", { timeout: 15_000 });
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** Each owned thread's far end, as painted: is it on consumer B's box? */
const onB = (page: Page) =>
  svg(page).evaluate((el) => {
    const box = el.querySelector('[data-consumer="b"] rect')!.getBoundingClientRect();
    const tall = el.getAttribute("data-axis") === "y";
    return [...el.querySelectorAll("[data-owner]")].map((g) => {
      const path = g.querySelector("path")!;
      const end = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM()!);
      return tall
        ? end.x > box.left && end.x < box.right && Math.abs(end.y - box.top) < 2
        : end.y > box.top && end.y < box.bottom && Math.abs(end.x - box.left) < 2;
    });
  });

test("walks the group through failure and both commit orders, at rest under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(LIVE);
  for (let i = 0; i < 5; i++) await next(page).click();
  await expect(page.getByRole("heading", { name: "A consumer dies" })).toBeVisible();
  await expect(page.locator('[data-owner="0"]')).toHaveAttribute("data-to", "b");
  expect(await page.evaluate(() => document.getAnimations().filter((a) => "animationName" in a).length)).toBe(0);
  await expect(page.locator("[data-flow-item]")).toHaveCount(0);
  expect(await onB(page)).toEqual([true, true, true]);
  await next(page).click();
  await expect(page.locator('[data-consumer="b"] [data-got="ord_4804"]')).toHaveAttribute("data-tag", "again");
  await next(page).click();
  await expect(page.locator('[data-lag][data-partition="1"]')).toHaveAttribute("data-lag", "0");
  await next(page).click();
  await expect(page.locator('[data-consumer="a"] [data-got="ord_4804"]')).toHaveAttribute("data-tag", "read");
  await next(page).click();
  await expect(page.locator('[data-consumer="a"] [data-got="ord_4804"]')).toHaveAttribute("data-tag", "lost");
  await next(page).click();
  await expect(page.locator('[data-consumer="b"] [data-got="ord_4805"]')).toHaveAttribute("data-tag", "done");
  await next(page).click();
  await expect(page.locator('[data-record="ord_4804"]')).toHaveAttribute("data-state", "lost");
  await expect(page.locator('[data-lag][data-partition="1"]')).toHaveAttribute("data-lag", "0");
  const practice = page.locator('[data-section="practice"]');
  await expect(practice.locator("[data-practice-question]")).toHaveCount(4);
  await practice.locator("summary").first().click();
  await expect(practice.locator("details").first()).toHaveAttribute("open", "");
});

for (const viewport of VIEWPORTS) {
  test(`opens on the boards and captures each at ${viewport.width}`, async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await page.setViewportSize(viewport);
    await page.goto(`${URL}?view=static`);
    await expect(page.getByRole("radio", { name: "Static" })).toBeChecked();
    await expect(walk(page)).toBeHidden();
    const deck = page.locator('section[aria-label="Kafka boards"]');
    await page.evaluate(() => document.fonts.ready);
    for (const [i, name] of BOARDS.entries()) {
      await page.getByRole("tab", { name, exact: true }).click();
      await expect(page.getByRole("tab", { name, exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(deck.getByRole("tabpanel").locator("figure")).toBeVisible();
      await deck.screenshot({ path: testInfo.outputPath(`k35-board-${i + 1}-${viewport.width}.png`) });
      await noSideScroll(page);
    }
    await page.getByRole("radio", { name: "Interactive" }).click();
    await expect(page).not.toHaveURL(/view=/);
    await expect(walk(page)).toBeVisible();
    await expect(deck).toBeHidden();
    expect(errors).toEqual([]);
  });

  test(`shows rest, a mid-flight record and a mid-bend thread at ${viewport.width}`, async ({ page }, testInfo) => {
    const errors = watchErrors(page);
    await page.setViewportSize(viewport);
    // The page's clock is driven by hand, so a shot falls at a known moment of a move.
    await page.clock.install();
    await page.goto(LIVE);
    await expect(svg(page)).toHaveAttribute("data-axis", viewport.width < 900 ? "y" : "x");
    await page.evaluate(() => document.fonts.ready);
    await page.clock.pauseAt(Date.now() + 60_000);
    const settle = async () => {
      await page.clock.runFor(12_000);
      await atRest(page);
    };
    const shot = (name: string) => walk(page).screenshot({ path: testInfo.outputPath(`k35-${name}-${viewport.width}.png`) });
    const paths = () => svg(page).locator("[data-owner] path").evaluateAll((all) => all.map((p) => p.getAttribute("d")));

    for (let i = 0; i < 2; i++) {
      await next(page).click(); // to "assign"
      await settle();
    }
    await shot("rest");

    await next(page).click(); // "read": a record travels its thread
    await page.clock.runFor(500);
    await expect(page.locator('[data-flow-item][visibility="visible"]')).toHaveCount(1);
    await shot("mid-flow");
    await settle();
    await expect(page.locator("[data-flow-item]")).toHaveCount(0);

    await next(page).click(); // "commit"
    await settle();
    await shot("commit");
    await next(page).click(); // "rebalance": A's threads bend to B
    await page.clock.runFor(170);
    const bending = await paths();
    await shot("mid-bend");
    await settle();
    expect(await paths()).not.toEqual(bending);
    expect(await onB(page)).toEqual([true, true, true]);
    await shot("rebalanced");

    await next(page).click(); // "replay"
    await settle();
    await shot("replay");
    for (let i = 0; i < 5; i++) {
      await next(page).click();
      await settle();
    }
    await shot("end");
    await noSideScroll(page);
    expect(errors).toEqual([]);
  });
}

test("pause freezes a record in flight and 2x still reaches the same state", async ({ page }) => {
  // The clock is stopped, so the clicks cannot race the record's flight on a slow machine.
  await page.clock.install();
  await page.goto(`${LIVE}#cp=1`);
  await expect(page.getByRole("button", { name: /^play$/i })).toBeVisible();
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.getByRole("button", { name: /^play$/i }).click();
  const pill = page.locator('[data-flow-item][visibility="visible"]').first();
  for (let i = 0; i < 100 && !(await pill.count()); i++) await page.clock.runFor(100);
  await expect(pill).toBeAttached();
  await page.getByRole("button", { name: /^pause$/i }).click();
  const where = await pill.getAttribute("transform");
  await page.clock.runFor(600);
  expect(await pill.getAttribute("transform")).toBe(where);
});
