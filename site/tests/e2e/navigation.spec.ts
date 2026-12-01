import { expect, test } from "@playwright/test";

test("desktop curriculum marks the current page and links every built page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/concepts/iceberg-one-commit/");
  const nav = page.getByRole("navigation", { name: "Curriculum" }).first();
  await expect(nav.getByText("Table formats", { exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "One Iceberg commit" })).toHaveAttribute("aria-current", "page");
  // Every curriculum row is built since batch 37, so a sibling in the group is a link, not quiet text.
  await expect(nav.getByRole("link", { name: "Hudi timeline and file groups" })).toHaveAttribute("href", "/concepts/hudi-timeline-and-file-groups/");
  await expect(page.getByRole("navigation", { name: "Page navigation" }).getByRole("link").last()).toBeVisible();
  await page.screenshot({ path: "../results/sprint-2/shots/nav-desktop.png" });
});

test("the component lab is served in development and left out of the built site", async ({ page }) => {
  const response = await page.goto("/kit/");
  // 4311 is `npm run preview`, the built site.
  expect(response?.status()).toBe(process.env.PORT === "4311" ? 404 : 200);
});

test("mobile drawer opens by keyboard and Escape restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/concepts/iceberg-one-commit/");
  const menu = page.getByRole("button", { name: "Menu" });
  await page.screenshot({ path: "../results/sprint-2/shots/nav-mobile-closed.png" });
  await menu.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Curriculum menu" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("link", { name: "One Iceberg commit" })).toHaveAttribute("aria-current", "page");
  await page.screenshot({ path: "../results/sprint-2/shots/nav-mobile-open.png" });
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(menu).toBeFocused();
});
