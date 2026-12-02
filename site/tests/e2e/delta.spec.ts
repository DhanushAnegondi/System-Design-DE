import { expect, test } from "@playwright/test";

const PAGE = "/concepts/delta-log-same-commit/";

for (const width of [1440, 390]) {
  test(`at ${width} the Delta block steps, switches views, shows a card and never scrolls sideways`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${PAGE}?view=interactive`);
    const stage = page.getByRole("group", { name: /^Delta table/ });
    await expect(stage).toContainText("no table yet");

    await page.getByRole("radio", { name: "v2", exact: true }).click();
    await expect(stage).toContainText("Current table: v2 · 158 rows");
    await expect(stage.getByRole("button", { name: /^data file .*, removed from the current snapshot/ })).toHaveCount(1);

    await page.getByRole("radio", { name: "2D" }).click();
    await expect(stage).toHaveAttribute("data-view", "2d");
    // The pointer rests where "2D" was clicked, which can be on a commit and open its card instead.
    await page.mouse.move(0, 0);
    await stage.getByRole("button", { name: /^commit v2/ }).focus();
    await expect(page.getByRole("dialog").filter({ hasText: "00000000000000000002.json" })).toBeVisible();
    await page.keyboard.press("Escape");
    await stage.locator('[data-file][data-state="fresh"], [data-file][data-state="live"]').first().hover();
    await expect(page.getByRole("dialog").filter({ hasText: "numRecords" })).toBeVisible();

    await page.getByRole("radio", { name: "eye level" }).click();
    await expect(stage).toHaveAttribute("data-camera", "32 0");
    // Step 6, time travel: the current table is v3 while v1 is read.
    await page.goto(`${PAGE}?view=interactive#cp=5`);
    await page.reload();
    await expect(stage).toContainText("Current table: v3 · 160 rows");
    await expect(stage).toContainText("Reading v1 · 155 rows");
    await expect(page.getByRole("radiogroup", { name: "Jump to commit" })).toBeVisible();
    await expect(stage.locator('[data-file][data-read="true"]')).toHaveCount(1);
    await stage.getByRole("button", { name: /Removed from current v3 · active in v1/ }).focus();
    await expect(page.getByRole("dialog").filter({ hasText: "Removed from current v3 · active in v1" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

const BOARDS = [
  ["Log and actions", ["_delta_log", "00000000000000000000.json", "metaData", "e446c3e1"]],
  ["Rewrite cost", ["151", "158", "154"]],
  ["Replay and VACUUM", ["155", "7 days", "_last_checkpoint"]],
  ["Delta vs Iceberg", ["Apache Iceberg", "Manifest", "catalog"]],
] as const;

for (const width of [1440, 390]) {
  test(`at ${width} the page opens on the four static boards`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${PAGE}?view=static`);
    const deck = page.getByRole("region", { name: "Delta log boards" });
    const block = page.getByRole("group", { name: /^Delta table/ });
    await expect(page.getByRole("radio", { name: "Static" })).toBeChecked();
    await expect(block).toBeHidden();
    await page.evaluate(() => document.fonts.ready);
    for (const [i, [name, words]] of BOARDS.entries()) {
      await deck.getByRole("tab", { name, exact: true }).click();
      const art = deck.getByRole("tabpanel").locator(width === 1440 ? ".sd-board-wide" : ".sd-board-stacked");
      await expect(art).toBeVisible();
      for (const word of words) await expect(art).toContainText(word);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      // No label may stick out of its drawing or its box.
      expect(await art.evaluate((el) => [...el.querySelectorAll("text")].filter((text) => {
        const t = text.getBoundingClientRect();
        if (!t.width) return false;
        const s = text.ownerSVGElement!.getBoundingClientRect();
        let box: Element | null = text.previousElementSibling;
        while (box && box.tagName !== "rect") box = box.previousElementSibling;
        const b = text.classList.contains("sd-board-code") && box ? box.getBoundingClientRect() : s;
        return t.left < b.left - 1 || t.right > b.right + 1 || t.left < s.left - 1 || t.right > s.right + 1;
      }).map((t) => t.textContent))).toEqual([]);
      await deck.screenshot({ path: `../results/sprint-2/shots/bd-${i + 1}-${width}.png`, style: "nextjs-portal { display: none; }" });
    }
    await page.getByRole("radio", { name: "Interactive" }).click();
    await expect(page).not.toHaveURL(/view=/);
    await expect(block).toBeVisible();
    await expect(deck).toBeHidden();
  });
}
