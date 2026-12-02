import type { Page } from "@playwright/test";

/** Texts that leave the box they are drawn in: board panels, or the four plates of the stage. */
export const spill = (page: Page, selector: string) =>
  page.locator(selector).evaluate((svg) => {
    const out = (label: Element, edge: DOMRect) => {
      const r = label.getBoundingClientRect();
      return r.left < edge.left - 0.5 || r.right > edge.right + 0.5 || r.bottom > edge.bottom + 0.5;
    };
    const plates = [...svg.querySelectorAll("rect[data-plate]")];
    if (plates.length) {
      return plates.flatMap((plate) => {
        const id = plate.getAttribute("data-plate")!;
        return [...svg.querySelectorAll(`[data-box="${id}"] text`)].filter((t) => out(t, plate.getBoundingClientRect())).map((t) => `${id}: ${t.textContent}`);
      });
    }
    // A board panel is a translated group (wide) or the whole svg (stacked); its first rect is its edge.
    const panels = svg.classList.contains("sd-board-wide") ? [...svg.querySelectorAll(":scope > g[transform]")] : [svg];
    return panels.flatMap((panel) => {
      const edge = panel.querySelector("rect")!.getBoundingClientRect();
      const texts = [...panel.querySelectorAll("text")];
      const rects = [...panel.querySelectorAll("rect")];
      // A box that leaves its panel, or a line of words printed across a box's edge.
      const struck = texts.filter((t) => {
        const a = t.getBoundingClientRect();
        return rects.some((rect) => {
          const b = rect.getBoundingClientRect();
          const meets = a.left < b.right - 1 && a.right > b.left + 1 && a.top + 3 < b.bottom && a.bottom - 3 > b.top;
          return meets && (a.left < b.left - 1 || a.right > b.right + 1 || a.top < b.top - 3 || a.bottom > b.bottom + 3);
        });
      });
      return [
        ...texts.filter((t) => out(t, edge)).map((t) => t.textContent),
        ...rects.filter((rect) => out(rect, edge)).map((rect) => `box past the panel ${rect.getAttribute("width")}x${rect.getAttribute("height")}`),
        ...struck.map((t) => `across a box edge: ${t.textContent}`),
      ];
    });
  });
