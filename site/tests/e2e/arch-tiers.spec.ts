// The tiers board on its lab route: no sideways scroll, text at least 9 px, a tapped node shows its job. Saves the
// shots for the design look.
import { expect, test } from "@playwright/test";

test.skip(process.env.PORT === "4311", "lab route /kit/arch-tiers exists on dev only");

for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  for (const theme of ["light", "dark"]) {
    test(`tiers board at ${width}, ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/kit/arch-tiers/");
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      const board = page.getByTestId(width === 1440 ? "board-wide" : "board-narrow");
      await expect(board).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "sideways scroll").toBeLessThanOrEqual(0);
      const small = await board.evaluate((el) =>
        [...el.querySelectorAll("*")]
          .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
          .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 9)
          .map((e) => e.textContent),
      );
      expect(small, "text under 9 px").toEqual([]);
      // No name or title is wider than its place.
      const spilled = await board.evaluate((el) =>
        [...el.querySelectorAll<HTMLElement>("button, [data-tier]")].filter((e) => e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight).map((e) => e.textContent),
      );
      expect(spilled, "text spills").toEqual([]);
      // Kafka's mark is near black: on the dark ground it must take the ink, like the name under it.
      if (theme === "dark") {
        const kafka = board.getByRole("button", { name: /^Kafka topic,/ });
        const ink = await kafka.getByText("Kafka topic").evaluate((e) => getComputedStyle(e).color);
        await expect(kafka.locator("[data-icon=kafka]")).toHaveCSS("color", ink);
      }
      await page.addStyleTag({ content: "nextjs-portal { display: none }" }); // the dev server's badge
      await page.mouse.move(0, 0);
      await board.screenshot({ path: `../results/batch13/board/${width}-${theme}.png` });
      await board.getByRole("button", { name: /^Spark,/ }).click();
      await expect(board.getByRole("status")).toContainText("writes data files");
      if (theme === "light") await page.screenshot({ path: `../results/batch13/board/${width}-tapped.png` });
    });
  }
}
