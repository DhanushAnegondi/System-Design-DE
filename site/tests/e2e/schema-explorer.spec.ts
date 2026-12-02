// The ported atlas explorer in a browser: what jsdom cannot show (canvas camera, drawn positions, phone layout).
import { expect, test, type Page } from "@playwright/test";

const url = "/kit/schema-explorer/";
const scale = (page: Page) => page.locator(".react-flow__viewport").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);

test("frames every table readably, and zoom, fit and reset move the camera", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url);
  const canvas = page.getByRole("group", { name: /Schema diagram/ });
  await expect(canvas.locator(".sx-table")).toHaveCount(6);
  await expect.poll(() => scale(page)).toBeGreaterThanOrEqual(0.9);
  // every table is whole on the canvas at the first view
  await expect.poll(() => canvas.evaluate((c) => {
    const box = c.getBoundingClientRect();
    return [...c.querySelectorAll(".sx-table")].filter((t) => {
      const r = t.getBoundingClientRect();
      return r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom;
    }).length;
  })).toBe(0);
  // The first view eases into place: read the scale only once it has stopped moving.
  let previous = 0;
  await expect.poll(async () => {
    const now = await scale(page);
    const still = now === previous;
    previous = now;
    return still;
  }, { intervals: [300] }).toBe(true);
  const start = await scale(page);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(() => scale(page)).toBeGreaterThan(start);
  await page.getByRole("button", { name: "Reset" }).click();
  await expect.poll(() => scale(page)).toBeCloseTo(start, 2);

  // the "2 keys" pill sits on its line, clear of both tables
  const pill = (await page.locator(".sx-pill").boundingBox())!;
  for (const name of ["fct_ride", "dim_station"]) {
    const t = (await canvas.locator(`.sx-table[data-table="${name}"]`).boundingBox())!;
    expect(pill.x + pill.width <= t.x || pill.x >= t.x + t.width).toBe(true);
  }

  await canvas.locator('.sx-table[data-table="dim_station"]').click();
  const sheet = page.getByRole("dialog", { name: "Station" });
  await expect(sheet.getByRole("table", { name: "Sample rows of dim_station" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
});

test("a phone gets the grouped list, with 24 px targets and no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  const explorer = page.getByRole("region", { name: "Bike-share schema" });
  await expect(explorer.locator(".sx-row")).toHaveCount(6);
  await expect(explorer.locator(".react-flow")).toHaveCount(0);
  for (const control of await explorer.locator("button, select").all()) {
    const box = (await control.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(24);
  }
  await explorer.getByRole("button", { name: /Ride fct_ride/ }).click();
  await expect(page.getByRole("dialog", { name: "Ride" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
