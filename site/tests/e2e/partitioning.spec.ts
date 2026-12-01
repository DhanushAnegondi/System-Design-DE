import { test, expect } from "@playwright/test";

test("partitioning lesson explains each system and reveals an answer", async ({ page }) => {
  await page.goto("/concepts/iceberg-partition-evolution/?view=static");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Partitioning and clustering");
  await expect(page.getByRole("radio", { name: "Static" })).toBeChecked();
  await expect(page.getByRole("tabpanel")).toContainText("Four meanings of partition");
  const walkthrough = page.getByRole("region", { name: "Rows landing in partitions" });
  await expect(walkthrough).toBeHidden();
  await page.getByRole("radio", { name: "Interactive" }).click();
  await expect(page).not.toHaveURL(/view=/);
  await expect(page.getByRole("region", { name: "Partitioning boards" })).toBeHidden();
  await walkthrough.getByRole("button", { name: /^next$/i }).click();
  await expect(page.getByRole("heading", { name: "Rows leave for 4 buckets" })).toBeVisible();
  for (const term of ["Kafka", "Iceberg", "Delta", "liquid clustering", "skew"]) {
    await expect(page.locator("article")).toContainText(term, { ignoreCase: true });
  }
  const practice = page.locator('[data-section="practice"]');
  await expect(practice.locator('[data-practice-question]')).toHaveCount(5);
  await practice.locator("summary").first().click();
  await expect(practice.locator("details").first()).toHaveAttribute("open", "");
});

for (const width of [1440, 390]) {
  test(`four static boards fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/concepts/iceberg-partition-evolution/?view=static");
    const deck = page.getByRole("region", { name: "Partitioning boards" });
    const panel = deck.getByRole("tabpanel");
    for (const [id, tab, evidence] of [
      ["engines", "Four engines", ["Spark", "Kafka", "Iceberg", "Delta Lake"]],
      ["buckets", "Bucket skew", ["255 of 300", "status leaves 2 empty", "status leaves 6 empty"]],
      ["routing", "Kafka and Spark", ["ord_4801", "ord_4802", "cus_014", "simulated"]],
      ["layouts", "Table layouts", ["split planning", "OPTIMIZE", "274 MB", "8.33 GB"]],
    ] as const) {
      await deck.getByRole("tab", { name: tab }).click();
      for (const value of evidence) await expect(panel).toContainText(value);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await deck.screenshot({
        path: `../results/sprint-2/shots/bp-${id}-${width}.png`,
        animations: "disabled",
        style: "nextjs-portal { display: none }",
      });
    }
  });
}
