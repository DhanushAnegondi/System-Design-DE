import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("the home page answers and has no critical accessibility violation", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("main")).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((violation) => violation.impact === "critical")).toEqual([]);
});

test("at 1440 a sizing result stays on one line", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/questions/idempotent-hourly-orders-load/");
  const tables = page.getByRole("table", { name: /^Size estimate/ });
  await expect(tables).toHaveCount(2);
  const lines = await tables.locator("tbody td:nth-child(3)").evaluateAll((cells) =>
    cells.map((cell) => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      return [cell.textContent, new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size];
    }),
  );
  expect(lines.filter(([, n]) => n !== 1)).toEqual([]);
});

for (const path of ["concepts/iceberg-one-commit", "concepts/source-target-reconciliation", "questions/idempotent-hourly-orders-load"]) {
  test(`${path}: no citation or source link in the page, and a closed Deep dive of at most 10`, async ({ page }) => {
    await page.goto(`/${path}/`);
    await expect(page.locator('a[aria-label^="source"]')).toHaveCount(0);
    const dive = page.locator("[data-section='sources'] details");
    await expect(dive).not.toHaveAttribute("open", "");
    await dive.locator("summary").click();
    expect(await dive.getByRole("link").count()).toBeLessThanOrEqual(10);
    await expect(page.locator('article a[href^="http"]:not(details a)')).toHaveCount(0);
  });
}
