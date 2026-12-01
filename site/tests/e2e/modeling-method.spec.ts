// M0, the modeling method page: eight steps, the captured schema and queries, practice at the end.
import { expect, test } from "@playwright/test";

const url = "/concepts/modeling-method/";

test("the method page holds its parts and keeps the step in the URL", async ({ page }) => {
  await page.goto(url, { waitUntil: "load" });
  // The schema explorer and the query lab mount only when their slot is scrolled to.
  const lazy = page.locator("[data-lazy-tool]");
  await expect(lazy).toHaveCount(2);
  for (const slot of await lazy.all()) await slot.scrollIntoViewIfNeeded();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The modeling method");
  await expect(page.locator("[data-method-flow] li:visible")).toHaveCount(8);
  await expect(page.getByRole("region", { name: "Bike-share schema" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Bike-share queries" })).toBeVisible();
  expect(await page.locator("main h2:visible").count()).toBeLessThanOrEqual(7);
  expect(await page.locator("[data-practice-question]").count()).toBeGreaterThanOrEqual(3);
  await expect(page.locator('[data-section="sources"] a[href^="http"]')).not.toHaveCount(0);
  // the diagram library's own credit link is not a citation
  expect(await page.locator('a[href^="http"]').filter({ hasNotText: "React Flow" }).count()).toBe(await page.locator('[data-section="sources"] a[href^="http"]').count());
  expect(await page.locator("main pre").first().innerText()).not.toContain("--");

  await page.getByRole("radio", { name: "Interactive" }).or(page.getByRole("button", { name: "Interactive" })).first().click();
  await page.getByRole("button", { name: /next/i }).first().click();
  await expect(page.locator("[data-method-stage]")).toContainText("Operations lead");
  await page.reload();
  await expect(page.locator("[data-method-stage]")).toContainText("Operations lead");
});

test("no horizontal overflow at 390 px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const suffix of ["", "?view=interactive"]) {
    await page.goto(url + suffix);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
});
