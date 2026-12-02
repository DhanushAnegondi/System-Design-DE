import { expect, test } from "@playwright/test";
import { spill } from "./spill";

const url = "/questions/idempotent-hourly-orders-load/";
const boards = ["Architecture", "Sizing", "Failure and recovery", "Naive vs idempotent", "Observability", "Production scale", "In production"];

for (const width of [1440, 390]) {
  test(`opens on the boards, draws each inside its panels and toggles at ${width}px`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${url}?view=static`);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole("radio", { name: "Static", exact: true })).toBeChecked();
    await expect(page.getByRole("tab")).toHaveText(boards);
    const svgs = width === 1440 ? ".sd-board-wide" : ".sd-board-stacked > div > svg:first-child";
    const found: string[] = [];
    for (const [i, name] of boards.slice(0, -1).entries()) { // "In production" has no static drawing
      await page.getByRole("tab", { name }).click();
      const panel = page.getByRole("tabpanel");
      const count = await panel.locator(svgs).count();
      expect(count).toBeGreaterThan(0);
      for (let n = 0; n < count; n++) {
        const bad = await spill(page, `[role="tabpanel"]:visible ${svgs} >> nth=${n}`);
        found.push(...bad.map((text) => `${name} ${n}: ${text}`));
      }
      await panel.screenshot({ path: `../results/sprint-2/shots/bq-${width}-board-${i + 1}.png` });
    }
    expect(found).toEqual([]);
    await page.getByRole("radio", { name: "Interactive" }).click();
    await expect(page).not.toHaveURL(/view=/);
    await expect(page.getByRole("region", { name: "Pipeline walkthrough" })).toBeVisible();
    await page.screenshot({ path: `../results/sprint-2/shots/bq-${width}-interactive.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}
