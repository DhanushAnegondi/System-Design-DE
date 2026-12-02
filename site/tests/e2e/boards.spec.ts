import { expect, test } from "@playwright/test";

// Lab routes are left out of the published build, which is served on 4311 (`npm run preview`).
test.skip(process.env.PORT === "4311", "lab route /kit/boards exists on dev only");

test("Kafka boards switch by keyboard and keep the view in the URL", async ({ page }) => {
  await page.goto("/kit/boards/");
  const staticView = page.getByRole("radio", { name: "Static", exact: true });
  await expect(page.getByRole("radio", { name: "Interactive" })).toBeChecked();
  await expect(page.getByRole("region", { name: "Kafka group walkthrough" })).toBeVisible();
  await staticView.click();
  await expect(page).toHaveURL(/\?view=static/);
  await page.reload();
  await expect(staticView).toBeChecked();
  const architecture = page.getByRole("tab", { name: "Architecture" });
  const table = page.getByRole("tab", { name: "Partitions" });
  await expect(architecture).toHaveAttribute("aria-selected", "true");
  const picture = page.getByRole("img", { name: "Kafka consumer group: billing" });
  await expect(picture).toBeVisible();
  await expect(picture.locator("rect").first()).toHaveCSS("fill", "rgb(255, 255, 255)");
  await architecture.focus();
  await architecture.press("ArrowRight");
  await expect(table).toBeFocused();
  await expect(table).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText("ord_4804");
  await page.getByRole("button", { name: "Previous board" }).click();
  await expect(architecture).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Next board" }).click();
  await expect(table).toHaveAttribute("aria-selected", "true");
  await table.focus();
  await table.press("End");
  await expect(page.getByRole("tab", { name: "Connected systems" })).toBeFocused();

  await page.getByRole("radio", { name: "Interactive" }).click();
  await expect(page).not.toHaveURL(/view=/);
  await expect(page.getByRole("region", { name: "Kafka group walkthrough" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("radio", { name: "Interactive" })).toBeChecked();
  await staticView.click();
  await expect(page).toHaveURL(/\?view=static/);
  await page.goBack();
  await expect(page.getByRole("radio", { name: "Interactive" })).toBeChecked();
});

test("Kafka architecture reflows and opens in a modal at 390 pixels", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/kit/boards/?view=static");
  await expect(page.getByRole("img", { name: "Producer: Orders service" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Kafka consumer group: billing" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const open = page.getByRole("button", { name: "Open board large" });
  await open.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(open).toBeFocused();
});
