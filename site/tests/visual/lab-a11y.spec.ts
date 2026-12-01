// axe on each lab route per theme and state; zero serious or critical violations (06, L-DC step 4).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { entries, openLab, themes, unbuilt } from "./parity-map";

for (const e of entries) {
  for (const theme of themes) {
    for (const state of e.states) {
      test(`${e.id} ${theme} ${state.name}`, async ({ page }) => {
        test.skip(unbuilt(e), `no page for ${e.route} yet`);
        await openLab(page, e, theme, state.name);
        // nextjs-portal is the dev-server indicator, not part of the component.
        const { violations } = await new AxeBuilder({ page }).exclude("nextjs-portal").analyze();
        const bad = violations
          .filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
        expect(bad).toEqual([]);
      });
    }
  }
}
