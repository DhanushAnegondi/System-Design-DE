import { readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { inScope } from "./scope";

// Every published topic page, so a new board is covered without editing this file.
const routes = ["concepts", "questions"].flatMap((track) =>
  readdirSync(`src/app/${track}`, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `/${track}/${entry.name}/`),
).filter(inScope);

for (const route of routes) {
  test(`no board on ${route} renders text under 9 px at 390`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${route}?view=static`);
    const tabs = page.locator(".sd-board-deck").getByRole("tab");
    await expect(tabs.first()).toBeVisible();
    const small: string[] = [];
    for (const tab of await tabs.all()) {
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      const found = await page.locator(".sd-board-deck [role=tabpanel]:visible").evaluate((panel) => {
        // SVG text and HTML text: the production board is drawn in HTML.
        const texts = [...panel.querySelectorAll<Element>("svg text, p, span, button, li")].filter(
          (t) => t.getClientRects().length && [...t.childNodes].some((c) => c.nodeType === 3 && c.textContent!.trim()),
        );
        return {
          count: texts.length,
          small: texts
            .map((t) => ({ px: parseFloat(getComputedStyle(t).fontSize) * (t instanceof SVGGraphicsElement ? t.getScreenCTM()!.a : 1), text: t.textContent }))
            .filter(({ px }) => px < 9)
            .map(({ px, text }) => `${px.toFixed(1)}px ${text}`),
        };
      });
      expect(found.count).toBeGreaterThan(0);
      const name = await tab.textContent();
      small.push(...found.small.map((line) => `${name}: ${line}`));
    }
    expect(small).toEqual([]);
  });
}
