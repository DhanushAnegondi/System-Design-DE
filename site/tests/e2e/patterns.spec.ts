import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const curriculum = JSON.parse(readFileSync("src/generated/curriculum.json", "utf-8"));

test("left menu shows whole titles, each branch ending at its row's middle", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/patterns/");
  const nav = page.locator("aside nav");
  const folded = nav.locator('button[aria-expanded="false"]');
  while (await folded.count()) await folded.first().click();
  const measure = () =>
    nav.evaluate((el) => {
      const titles = [...el.querySelectorAll<HTMLElement>("li [data-title]")];
      const off = [...el.querySelectorAll("ul")].flatMap((ul) => {
        const box = ul.parentElement!;
        const ends = [...box.querySelectorAll<SVGPathElement>("path[data-branch]")].map((p) => p.getPointAtLength(p.getTotalLength()).y + box.getBoundingClientRect().top);
        const mids = [...ul.querySelectorAll("li[data-row]")].map((li) => li.getBoundingClientRect().top + li.getBoundingClientRect().height / 2);
        return mids.filter((mid, i) => !(Math.abs(mid - ends[i]) <= 2));
      });
      return { count: titles.length, cut: titles.filter((t) => t.scrollWidth > t.clientWidth || t.scrollHeight > t.clientHeight + 1).map((t) => t.textContent), off: off.length };
    });
  await expect.poll(async () => (await measure()).off).toBe(0);
  const result = await measure();
  // Every topic of the unfolded menu is measured.
  expect(result.count).toBe(curriculum.topics.length);
  expect(result.cut).toEqual([]);
});

for (const [width, height] of [[1440, 64], [390, 128]]) {
  test(`header keeps its height and the hub does not scroll sideways at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/patterns/");
    await expect(page.getByRole("banner").getByRole("link", { name: "Patterns" })).toBeVisible();
    expect(await page.locator("header").evaluate((h) => ((h as HTMLElement).offsetHeight ? h : h.firstElementChild!).getBoundingClientRect().height)).toBeLessThanOrEqual(height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
