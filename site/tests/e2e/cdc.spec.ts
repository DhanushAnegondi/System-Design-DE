// Change data capture page: boards, walkthrough, cases and practice at desk and phone width.
import { expect, test, type Page } from "@playwright/test";
import { spill } from "./spill";

const url = "/concepts/cdc-wal-debezium/";
const boards = ["Stream", "Net change", "One transaction", "Other ways", "In production"];
const shots = "../results/batch5/shots";
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const width of [1440, 390]) {
  test(`boards, walkthrough and lesson at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${url}?view=static`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const shot = (name: string) => `${shots}/cdc-${width}-${name}.png`;

    await expect(page.getByRole("tab")).toHaveText(boards);
    for (const [i, name] of boards.entries()) {
      await page.getByRole("tab", { name }).click();
      const panel = page.getByRole("tabpanel");
      if (name !== "In production") {
        const svgs = width === 1440 ? ".sd-board-wide" : ".sd-board-stacked > div > svg:first-child";
        const count = await panel.locator(svgs).count();
        expect(count, name).toBeGreaterThan(0);
        for (let n = 0; n < count; n++) expect(await spill(page, `[role="tabpanel"]:visible ${svgs} >> nth=${n}`), `${name} ${n}`).toEqual([]);
      }
      await panel.screenshot({ path: shot(`board-${i + 1}`) });
    }
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: shot("page"), fullPage: true });

    await page.getByRole("radio", { name: "Interactive" }).click();
    const stage = page.locator("[data-walkthrough-stage]");
    for (let step = 0; step <= 4; step++) {
      if (step) await page.getByRole("button", { name: /^next$/i }).click();
      // Every line of text stays inside its own box.
      const out = await stage.locator("[data-block]").evaluateAll((blocks) =>
        blocks.flatMap((block) => {
          const box = block.querySelector("rect")!.getBoundingClientRect();
          return [...block.querySelectorAll("text")].filter((t) => t.getBoundingClientRect().right > box.right).map((t) => t.textContent);
        }),
      );
      expect(out, `step ${step}`).toEqual([]);
      if (step === 0 || step === 3 || step === 4) await stage.screenshot({ path: shot(`step-${step}`) });
    }
    await expect(stage.locator('[data-block="current"] [data-row]')).toHaveText(["4821 refunded", "4823 new", "4824 paid"]);

    const cases = page.getByRole("radiogroup", { name: "What happens to the run" });
    await cases.getByRole("radio", { name: "Late change" }).click();
    await expect(page.getByText("came back as paid v1")).toBeVisible();
    await cases.locator("..").screenshot({ path: shot("late") });

    const practice = page.locator('[data-section="practice"]');
    await expect(practice.locator("[data-practice-question]")).toHaveCount(4);
    for (const summary of await practice.locator("summary").all()) await summary.click();
    await practice.screenshot({ path: shot("practice") });
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    // No table or code block scrolls sideways inside its card.
    const clipped = await page.locator("main table, main pre").evaluateAll((all) =>
      all.filter((el) => el.getClientRects().length && el.parentElement!.scrollWidth > el.parentElement!.clientWidth + 1).map((el) => el.textContent!.slice(0, 60)),
    );
    expect(clipped).toEqual([]);
    expect(errors).toEqual([]);
  });
}
