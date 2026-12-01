import { readdirSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { inScope } from "./scope";

// Every published page, so a new board is covered without editing this file.
const routes = ["concepts", "questions"].flatMap((track) =>
  readdirSync(`src/app/${track}`, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `/${track}/${entry.name}/`),
).filter(inScope);

/**
 * Connectors that are ruled lines, run behind a box they do not join, or wave between level ports; and labels that a
 * connector or a node box covers. A box is a drawn rect or an architecture tile. One that holds or touches an end of
 * the thread is its own node or a container round it.
 */
function faults(page: Page, root: string) {
  return page.locator(root).evaluateAll((roots) => {
    const shown = (e: Element) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const all = (selector: string) => roots.flatMap((r) => [...r.querySelectorAll<SVGElement>(selector)]).filter(shown);
    const found: string[] = [];
    // Board wires, arch map edges and architecture diagram edges: anything drawn in a connector colour.
    const wires = all("path[data-thread]") as unknown as SVGPathElement[];
    for (const ruled of all(".sd-board polyline")) found.push(`polyline ${ruled.getAttribute("points")}`);
    for (const path of wires) if (!/C/.test(path.getAttribute("d")!)) found.push(`ruled ${path.getAttribute("d")}`);
    for (const path of wires) {
      const to = path.getScreenCTM()!;
      const length = path.getTotalLength();
      const points: DOMPoint[] = [];
      for (let at = 0; at < length; at += 2) points.push(path.getPointAtLength(at).matrixTransform(to));
      points.push(path.getPointAtLength(length).matrixTransform(to));
      const [a, b] = [points[0], points.at(-1)!];
      const d = path.getAttribute("d");
      // The svg's own rects, the tiles an architecture map lays after it and an architecture view's nodes before it.
      const boxes = [...path.ownerSVGElement!.querySelectorAll("rect"), ...path.ownerSVGElement!.parentElement!.querySelectorAll(":scope > [data-id], :scope > svg ~ *")];
      for (const box of boxes) {
        if (box.matches("svg") || box.closest("defs, clipPath, mask") || !box.getClientRects().length) continue;
        const r = box.getBoundingClientRect();
        if (r.width < 24 || r.height < 12) continue;
        const near = (p: DOMPoint) => p.x > r.left - 8 && p.x < r.right + 8 && p.y > r.top - 8 && p.y < r.bottom + 8;
        if (near(a) || near(b)) continue;
        if (points.some((p) => p.x > r.left + 2 && p.x < r.right - 2 && p.y > r.top + 2 && p.y < r.bottom - 2)) {
          found.push(`behind a box "${box.textContent || box.parentElement!.textContent}": ${d}`);
        }
      }
      // Level ends take one arc: the path keeps to one side of the straight line between them.
      if (Math.min(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) < 1.5) {
        const chord = Math.hypot(b.x - a.x, b.y - a.y);
        const sides = points.map((p) => ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / chord);
        if (Math.max(...sides) > 1 && Math.min(...sides) < -1) found.push(`S between level ends ${d}`);
      }
    }
    const labels = all(".sd-board-arrowLabel, [data-edge-label]");
    for (const label of labels) {
      const box = label.getBoundingClientRect();
      for (const path of wires) {
        const to = path.getScreenCTM()!;
        const length = path.getTotalLength();
        for (let at = 0; at <= length; at += 2) {
          const p = path.getPointAtLength(at).matrixTransform(to);
          if (p.x > box.left + 1 && p.x < box.right - 1 && p.y > box.top + 2 && p.y < box.bottom - 2) {
            found.push(`"${label.textContent}" crossed by ${path.getAttribute("d")}`);
            break;
          }
        }
      }
    }
    return { wires: wires.length, found };
  });
}

// The check itself: a wire under a box and a wave between level ports are named; a clean arc into a container is not.
test("the thread check names a wire behind a box and a level S", async ({ page }) => {
  const tile = (x: number, name: string) => `<g><rect x="${x}" y="40" width="60" height="40" fill="none"/><text x="${x + 4}" y="64">${name}</text></g>`;
  await page.setContent(`<main><div><svg width="400" height="200">
    <rect x="0" y="0" width="400" height="120" fill="none"/>
    ${tile(10, "from")}${tile(170, "middle")}${tile(330, "to")}
    <path data-thread d="M70 60C170 64 230 64 330 60" fill="none" stroke="black"/>
    <path data-thread d="M70 150C170 190 230 110 330 150" fill="none" stroke="black"/>
    <path data-thread d="M70 75C100 90 140 90 170 75" fill="none" stroke="black"/>
  </svg></div></main>`);
  const { found } = await faults(page, "main");
  expect(found).toEqual(['behind a box "middle": M70 60C170 64 230 64 330 60', "S between level ends M70 150C170 190 230 110 330 150"]);
});

// An architecture view lays its node boxes before the svg, with no rect of their own.
test("the thread check names a wire behind a node box laid before the svg", async ({ page }) => {
  await page.setContent(`<main><div style="position:relative">
    <div data-id="middle" style="position:absolute;left:170px;top:40px;width:60px;height:40px">middle</div>
    <svg width="400" height="200" style="position:absolute;left:0;top:0"><path data-thread d="M70 60C170 64 230 64 330 60" fill="none" stroke="black"/></svg>
  </div></main>`);
  const { found } = await faults(page, "main");
  expect(found).toEqual(['behind a box "middle": M70 60C170 64 230 64 330 60']);
});

for (const width of [1440, 390]) {
  for (const route of routes) {
    test(`boards on ${route} join with clear threads at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${route}?view=static`);
      const tabs = page.locator(".sd-board-deck").getByRole("tab");
      const bad: string[] = [];
      let wires = 0;
      await expect(tabs.first()).toBeVisible();
      for (const tab of await tabs.all()) {
        await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        const { found, wires: drawn } = await faults(page, ".sd-board-deck [role=tabpanel]:visible");
        wires += drawn;
        const name = await tab.textContent();
        bad.push(...found.map((line) => `${name}: ${line}`));
      }
      bad.push(...(await faults(page, "main")).found);
      expect([...new Set(bad)]).toEqual([]);
      expect(wires, "connectors measured on the boards").toBeGreaterThan(0);
    });
  }
}
