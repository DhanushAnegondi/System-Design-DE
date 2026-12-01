// interrogate.md findings 1 and 2, code.md finding 6. Run against the static export (PORT=4311).
import { expect, test, type Page } from "@playwright/test";

const url = "/concepts/modeling-method/";
const explorer = (page: Page) => page.getByRole("region", { name: "Bike-share schema" });
const reach = async (page: Page) => {
  await page.goto(url);
  const slot = page.locator("[data-lazy-tool]").first();
  if (await slot.count()) await slot.scrollIntoViewIfNeeded();
  await expect(explorer(page).getByRole("switch", { name: "Billing" })).toBeVisible();
};

/** Tables not wholly inside the canvas, and the smallest on-screen size of a table's name, in px. */
const look = (page: Page, tables: string[]) =>
  explorer(page).locator(".react-flow").evaluate((pane, names) => {
    const box = pane.getBoundingClientRect();
    const cards = names.map((n) => pane.querySelector<HTMLElement>(`.sx-table[data-table="${n}"]`)!);
    return {
      outside: names.filter((_, i) => {
        const r = cards[i].getBoundingClientRect();
        return r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1;
      }),
      scale: new DOMMatrix(getComputedStyle(pane.querySelector(".react-flow__viewport")!).transform).a,
    };
  }, tables);

for (const [module, tables] of [["Billing", ["fct_charge"]], ["Maintenance", ["fct_part_used", "dim_part"]]] as const) {
  test(`switching ${module} on brings its tables into view, readable, at 1440`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await reach(page);
    await explorer(page).getByRole("switch", { name: module }).click();
    await expect.poll(async () => (await look(page, [...tables])).outside).toEqual([]);
    expect((await look(page, [...tables])).scale).toBeGreaterThanOrEqual(0.9);
    // Reset goes back to the first view: no module on.
    await explorer(page).getByRole("button", { name: "Reset" }).click();
    await expect(explorer(page).getByRole("switch", { name: module })).toHaveAttribute("aria-checked", "false");
    await expect(explorer(page).locator(".sx-table")).toHaveCount(6);
  });
}

test("on a phone a switched-on module's tables scroll into view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await reach(page);
  await explorer(page).getByRole("switch", { name: "Billing" }).click();
  await expect(explorer(page).locator('.sx-row[data-table="fct_charge"]')).toBeInViewport();
});

test("the schema and query tools load when reached, not with the page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url, { waitUntil: "networkidle" });
  await expect(page.locator(".sx, .qw")).toHaveCount(0);
  for (const slot of await page.locator("[data-lazy-tool]").all()) await slot.scrollIntoViewIfNeeded();
  await expect(explorer(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Bike-share queries" })).toBeVisible();
});

test("link prefetches are served, with no console error", async ({ page, request }) => {
  for (const path of ["/concepts/errors-and-replay/__next.concepts.errors-and-replay.__PAGE__.txt", "/patterns/__next.patterns.__PAGE__.txt"])
    expect((await request.get(path)).status(), path).toBe(200);
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(`${m.text()} ${m.location().url}`));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.mouse.wheel(0, 100_000);
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});
