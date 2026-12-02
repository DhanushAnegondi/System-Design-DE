import { test, expect, type Page } from "@playwright/test";

const URL = "/concepts/errors-and-replay/";
const LIVE = `${URL}?view=interactive`;
const BOARDS = [
  ["Retry routing", ["ord_4821", "ord_4822", "ord_4823", "ord_4824", "abc", "RetriableException"]],
  ["Fail fast or DLQ", ["errors.tolerance=none", "errors.tolerance=all", "__connect.errors.", "ord_4824"]],
  ["Replay and upsert", ["ord_4822", "55.27", "source version", "GROUP BY order_id"]],
  ["Sizing and Airflow", ["5,000", "70 MB", "12,000", "up_for_retry", "AirflowFailException", "Backfill"]],
] as const;
const svg = (page: Page) => page.locator('[data-walkthrough-stage] svg[role="img"]');
const button = (page: Page, name: RegExp) => page.getByRole("button", { name }).first();
const showStage = (page: Page) => page.locator("[data-walkthrough-stage]").evaluate((el) => el.scrollIntoView({ block: "end" }));

test("sets the bad record aside, then duplicates only without a key, at rest under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(LIVE);
  for (let i = 0; i < 3; i++) await button(page, /^next$/i).click();
  await expect(page.locator('[data-place="dlq"]')).toHaveAttribute("data-record", "ord_4822");
  expect(await page.evaluate(() => document.getAnimations().filter((a) => "animationName" in a).length)).toBe(0);
  for (let i = 0; i < 5; i++) await button(page, /^next$/i).click();
  await expect(page.locator('[data-place="sink"]')).toHaveCount(5);
  await button(page, /^next$/i).click();
  await expect(page.locator('[data-place="sink"]')).toHaveCount(4);
  const practice = page.locator('[data-section="practice"]');
  await expect(practice.locator("[data-practice-question]")).toHaveCount(4);
  await practice.locator("summary").first().click();
  await expect(practice.locator("details").first()).toHaveAttribute("open", "");
  // Prose and practice answer: retry follows the error type, not the value.
  const second = practice.locator("details").nth(1);
  await second.locator("summary").click();
  await expect(second).toContainText("non-retriable validation error");
  await expect(second).toContainText("error type raised, not the value");
  await expect(page.locator('main [data-section="flow"]')).toContainText("error type raised decides whether there is a retry, not the value");
});

// Step number, name, and the time (ms into the step's motion) of the mid-move picture.
const SHOTS = [
  [3, "aside", 400],
  [5, "retry", 1100],
  [7, "replay", 450],
  [9, "keyed", 500],
] as const;

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`opens on the static boards and captures each at ${viewport.width}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto(`${URL}?view=static`);
    const deck = page.getByRole("region", { name: "Errors and replay boards" });
    const walk = page.locator('section[aria-label="Errors and replay walkthrough"]');
    await expect(page.getByRole("radio", { name: "Static" })).toBeChecked();
    await expect(walk).toBeHidden();
    await expect(deck.getByRole("tab", { name: BOARDS[0][0] })).toHaveAttribute("aria-selected", "true");
    await page.evaluate(() => document.fonts.ready);
    for (const [i, [name, words]] of BOARDS.entries()) {
      const tab = deck.getByRole("tab", { name, exact: true });
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      const artwork = deck.getByRole("tabpanel").locator(viewport.width === 1440 ? ".sd-board-wide" : ".sd-board-stacked");
      await expect(artwork).toBeVisible();
      for (const word of words) await expect(artwork).toContainText(word);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await deck.screenshot({
        path: testInfo.outputPath(`be-board-${i + 1}-${viewport.width}.png`),
        style: "nextjs-portal { display: none; }",
      });
    }
    await page.getByRole("radio", { name: "Interactive" }).click();
    await expect(page).not.toHaveURL(/view=/);
    await expect(walk).toBeVisible();
    await expect(deck).toBeHidden();
  });

  test(`captures mid-move and end of four steps at ${viewport.width}`, async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.setViewportSize(viewport);
    // The page's clock is driven by hand, so the step stays in motion while the picture is taken.
    await page.clock.install();
    await page.goto(LIVE);
    await expect(button(page, /^next$/i)).toBeVisible();
    await page.clock.pauseAt(Date.now() + 60_000);
    const rest = async () => {
      await page.clock.runFor(12_000);
      await expect(svg(page)).not.toHaveAttribute("data-moving", "");
    };
    const path = (name: string) => testInfo.outputPath(`ic-errors-${viewport.width}-${name}.png`);
    let at = 0;
    for (const [step, name, ms] of SHOTS) {
      while (at < step - 1) {
        await button(page, /^next$/i).click();
        await rest();
        at++;
      }
      await button(page, /^next$/i).click();
      await expect(svg(page)).toHaveAttribute("data-moving", "");
      await showStage(page);
      const moving = await page.evaluate((time) => {
        const all = document.getAnimations().filter((a) => "animationName" in a);
        all.forEach((a) => {
          a.pause();
          a.currentTime = time;
        });
        return all.length;
      }, ms);
      expect(moving, name).toBeGreaterThan(0);
      await page.screenshot({ path: path(`${name}-mid`) });
      // Replay the step and let it finish.
      await button(page, /^back$/i).click();
      await rest();
      await button(page, /^next$/i).click();
      await expect(svg(page)).toHaveAttribute("data-moving", "");
      await rest();
      await showStage(page);
      await page.screenshot({ path: path(`${name}-end`) });
      at = step;
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}
