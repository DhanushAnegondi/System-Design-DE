import { expect, test } from "@playwright/test";
import { spill } from "./spill";

const URL = "/concepts/iceberg-one-commit/";
const BOARDS = [
  ["Logical rows", ["db.orders", "ord_4956", "ord_5019", "ord_4905", "5414115120369836327"]],
  ["Internal architecture", ["Catalog Layer", "Metadata Layer", "Data Layer", "00001-27653bf5", "00002-53e237b0"]],
  ["Scan and time travel", ["7108181474001004279", "2026-11-24", "1673427146111657993", "155"]],
  ["Overwrite and expiry", ["DELETED", "ADDED", "149", "11", "PyIceberg 0.12.0"]],
  ["Ecosystem and checks", ["AWS Glue", "Spark Iceberg reader", "154", "1,440", "4,320", "10,080"]],
] as const;

const shot = (name: string) => `../results/sprint-2/shots/bi-${name}.png`;

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`opens on the static boards and captures each at ${viewport.width}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

    await page.setViewportSize(viewport);
    await page.goto(`${URL}?view=static`);
    const deck = page.getByRole("region", { name: "Iceberg commit boards" });
    const walk = page.locator('section[aria-label="Commit walkthrough"]');
    await expect(page.getByRole("radio", { name: "Static", exact: true })).toBeChecked();
    await expect(walk).toBeHidden();
    await expect(deck.getByRole("tab", { name: BOARDS[0][0], exact: true })).toHaveAttribute("aria-selected", "true");
    await page.evaluate(() => document.fonts.ready);

    for (const [i, [name, words]] of BOARDS.entries()) {
      const tab = deck.getByRole("tab", { name, exact: true });
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      const panel = deck.getByRole("tabpanel");
      const artwork = panel.locator(viewport.width === 1440 ? ".sd-board-wide" : ".sd-board-stacked");
      await expect(artwork).toBeVisible();
      for (const word of words) await expect(artwork).toContainText(word);

      const svgs = viewport.width === 1440 ? ".sd-board-wide" : ".sd-board-stacked > div > svg:first-child";
      const count = await panel.locator(svgs).count();
      expect(count).toBeGreaterThan(0);
      for (let n = 0; n < count; n++) {
        expect(await spill(page, `[role="tabpanel"]:visible ${svgs} >> nth=${n}`), `${name} #${n}`).toEqual([]);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await deck.screenshot({
        path: shot(`board-${i + 1}-${viewport.width}`),
        style: "nextjs-portal { display: none; }",
      });
    }

    await page.getByRole("radio", { name: "Interactive", exact: true }).click();
    await expect(page).not.toHaveURL(/view=/);
    await expect(walk).toBeVisible();
    await expect(deck).toBeHidden();
    await expect(page.getByRole("group", { name: /^Iceberg table/ })).toBeVisible();
    expect(errors).toEqual([]);
  });
}
