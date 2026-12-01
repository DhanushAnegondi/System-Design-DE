// M3, keys and conformed dimensions: the page's parts, the walkthrough, and both widths.
import { expect, test } from "@playwright/test";

const url = "/concepts/keys-and-conformed-dimensions/";

test("the page holds its parts, and the walkthrough reaches its last step", async ({ page }) => {
  await page.goto(url, { waitUntil: "networkidle" });
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Keys and conformed dimensions");
  await expect(main.getByRole("table", { name: "Bus matrix: processes by dimension" })).toBeVisible();
  const h2 = await main.locator("h2:visible").count();
  expect(h2).toBeGreaterThan(0);
  expect(h2).toBeLessThanOrEqual(7);
  expect(await main.locator("[data-practice-question]").count()).toBeGreaterThanOrEqual(3);
  const links = main.locator('[data-section="sources"] a[href^="http"]');
  await expect(links).not.toHaveCount(0);
  expect(await links.count()).toBeLessThanOrEqual(10);
  expect(await main.locator('a[href^="http"]').count()).toBe(await links.count());
  const code = await main.locator("pre").allInnerTexts();
  expect(code.length).toBeGreaterThan(0);
  expect(code.join("\n")).not.toContain("--");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${url}?view=interactive`, { waitUntil: "networkidle" });
  const next = page.getByRole("main").getByRole("button", { name: /^next/i }).first();
  for (let i = 0; i < 6; i++) await next.click();
  await expect(page.locator("[data-walkthrough-stage]")).toContainText("nothing written");
  await expect(next).toBeDisabled();
});

for (const width of [1440, 390]) {
  test(`nothing scrolls sideways and no code is clipped at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const suffix of ["", "?view=interactive"]) {
      await page.goto(url + suffix, { waitUntil: "networkidle" });
      for (const summary of await page.locator("main summary:visible").all()) await summary.click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      const clipped = await page.locator("main pre:visible, main table:visible").evaluateAll((all) => all.filter((e) => e.scrollWidth > e.parentElement!.clientWidth + 1).length);
      expect(clipped).toBe(0);
    }
  });
}
