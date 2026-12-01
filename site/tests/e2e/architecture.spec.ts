// Q-07: N4 on the question page, in a real browser (hover timing, pin, toggles, reduced motion).
import { expect, test, type Locator } from "@playwright/test";

const PAGE = "/questions/idempotent-hourly-orders-load/?view=interactive";

test.beforeEach(async ({ page }) => {
  await page.goto(PAGE);
  await page.waitForLoadState("networkidle"); // a click before hydration does nothing
});

test("hover opens a card, click pins it, another hover does not steal it, Esc unpins", async ({ page }) => {
  const postgres = page.locator('[data-id="postgres"]');
  const card = page.getByRole("dialog", { name: "Postgres" });
  await postgres.hover();
  await expect(card).toBeVisible();
  await postgres.click();
  await page.locator('[data-id="iceberg"]').hover();
  await expect(card).toBeVisible();
  await expect(page.locator('a[href^="#src-"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
});

test("the load toggle drives the scope and the load toggle keeps keyboard focus", async ({ page }) => {
  const naive = page.getByRole("radio", { name: "naive load" });
  await naive.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "idempotent load" })).toBeFocused();
  await expect(page.getByRole("radio", { name: "idempotent load" })).toBeChecked();
});

test("reduced motion leaves no transition longer than the reduced token", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator('[data-id="postgres"]').click();
  const longest = await page.locator('[data-id="postgres"]').evaluate((node) => {
    const card = document.getElementById(node.getAttribute("aria-controls")!)!;
    return Math.max(
      ...[node, card].flatMap((el) => getComputedStyle(el).transitionDuration.split(",").map(parseFloat)),
    );
  });
  expect(longest).toBeLessThanOrEqual(0.01);
});

/** Waits for the card's entry transition to end, however slow the machine is. */
const settled = (card: Locator) => card.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));

for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  test.describe(`at ${width} px`, () => {
    test.use({ viewport: { width, height } });

    test("title, instruction, toggles, diagram, controls, caption, then text", async ({ page }) => {
      await expect(page.getByText("Pick a load", { exact: false })).toBeVisible();
      const tops: number[] = [];
      const diagram = page.getByRole("group", { name: "Architecture diagram" });
      const controls = page.getByRole("group", { name: "Step controls" });
      for (const locator of [
        page.getByRole("heading", { level: 1 }),
        page.getByText("Pick a load", { exact: false }),
        page.getByRole("radiogroup", { name: "load" }),
        diagram,
        controls,
        page.locator("[aria-atomic='true']"),
        page.getByRole("heading", { name: "Requirements" }),
      ]) {
        tops.push((await locator.boundingBox())!.y);
      }
      expect(tops).toEqual([...tops].sort((a, b) => a - b));
      // The reader can act on the first screen (the bar sticks to its bottom), and the drawing starts on it.
      const bar = (await controls.boundingBox())!;
      expect((await diagram.boundingBox())!.y).toBeLessThan(width < 640 ? height * 0.75 : height / 2 + 50);
      await page.getByRole("region", { name: "Pipeline walkthrough" }).evaluate((el) => el.scrollIntoView());
      const stuck = (await controls.boundingBox())!;
      expect(bar.width).toBeGreaterThan(0);
      expect(stuck.y + stuck.height).toBeLessThanOrEqual(height);
    });

    test("the diagram does not scroll sideways", async ({ page }) => {
      const diagram = page.getByRole("group", { name: "Architecture diagram" });
      await expect.poll(() => diagram.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    });

    test("a pinned card covers no toggle, control or caption", async ({ page }) => {
      for (const id of ["extract", "iceberg", "postgres", "scheduler"]) {
        await page.locator(`[data-id="${id}"]`).click();
        const card = page.getByRole("dialog");
        await expect(card).toBeVisible();
        await settled(card);
        const a = (await card.boundingBox())!;
        for (const other of [
          page.getByRole("radiogroup", { name: "load" }),
          page.getByRole("group", { name: "Step controls" }),
          page.locator("[aria-atomic='true']"),
        ]) {
          const b = (await other.boundingBox())!;
          const covers = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
          expect(covers, id).toBe(false);
        }
        await page.keyboard.press("Escape");
        await expect(card).toBeHidden();
      }
    });

    test("the extract card shows its SQL without a sideways scroll", async ({ page }) => {
      await page.getByRole("button", { name: "next", exact: true }).click();
      await page.getByRole("button", { name: "next", exact: true }).click();
      await page.locator('[data-id="extract"]').click();
      await page.getByRole("dialog").getByText("Show SQL").click();
      const sql = page.getByRole("dialog").locator("pre");
      await expect(sql).toBeVisible();
      expect(await sql.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    });
  });
}

test("a reload restores the load and the step", async ({ page }) => {
  await page.getByRole("radio", { name: "idempotent load" }).click();
  await page.getByRole("button", { name: "Backfill", exact: true }).click();
  const caption = await page.locator("[aria-atomic='true']").innerText();
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("radio", { name: "idempotent load" })).toBeChecked();
  await expect.poll(() => page.locator("[aria-atomic='true']").innerText()).toBe(caption);
});

test.describe("the Iceberg card", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("is under 190 px, covers no node, and sets its sentence in the body face", async ({ page }) => {
    // The tallest case: a loaded table, with the concept link.
    await page.getByRole("radio", { name: "idempotent load" }).click();
    await page.getByRole("button", { name: "Rerun", exact: true }).click();
    await page.locator('[data-id="iceberg"]').hover();
    const card = page.getByRole("dialog", { name: "Iceberg table" });
    await expect(card).toBeVisible();
    await settled(card);
    const a = (await card.boundingBox())!;
    expect(a.height).toBeLessThan(190);
    await expect(card.getByRole("table")).toHaveCount(0);
    const top = async (key: string) => (await card.getByText(key, { exact: true }).boundingBox())!.y;
    expect(await top("rows")).toBe(await top("orders"));
    for (const id of ["scheduler", "postgres", "extract", "staging", "merge", "iceberg"]) {
      const b = (await page.locator(`[data-id="${id}"]`).boundingBox())!;
      const covers = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      expect(covers, id).toBe(false);
    }
    const face = (text: string) => card.getByText(text, { exact: false }).evaluate((el) => getComputedStyle(el).fontFamily);
    const title = await face("Iceberg table");
    expect(await face("A catalog tracks")).toBe(title);
    expect(await face("orders")).not.toBe(title);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("a pinned card sits below the diagram inside the gutter and closes with its button", async ({ page }) => {
    await page.locator('[data-id="postgres"]').click();
    const card = page.getByRole("dialog", { name: "Postgres" });
    await expect(card).toBeVisible();
    const box = (await card.boundingBox())!;
    const diagram = (await page.getByRole("group", { name: "Architecture diagram" }).boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(diagram.y + diagram.height);
    expect(box.x).toBeGreaterThanOrEqual(16);
    expect(box.x + box.width).toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth - 16));
    await card.getByRole("button", { name: "Close details" }).click();
    await expect(card).toBeHidden();
  });
});

for (const width of [1440, 390]) {
  test(`no edge label lies on a node box at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("group", { name: "Architecture diagram" })).toBeVisible();
    const hits = await page.evaluate(() => {
      const box = (e: Element) => e.getBoundingClientRect();
      const shown = (e: Element) => box(e).width > 0;
      const nodes = [...document.querySelectorAll("[data-id]")].filter((e) => !(e instanceof SVGElement) && shown(e));
      const labels = [...document.querySelectorAll("[data-id] text, svg text")].filter(shown);
      const found = labels.flatMap((l) =>
        nodes
          .filter((n) => box(l).left < box(n).right && box(n).left < box(l).right && box(l).top < box(n).bottom && box(n).top < box(l).bottom)
          .map((n) => `${l.textContent} on ${n.getAttribute("data-id")}`),
      );
      return { nodes: nodes.length, labels: labels.length, found: [...new Set(found)] };
    });
    expect(hits.nodes).toBeGreaterThan(5);
    expect(hits.labels).toBeGreaterThan(4);
    expect(hits.found).toEqual([]);
  });
}

for (const width of [1440, 390]) {
  test(`both checks tables read without sideways scroll or mid-word cuts at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const run of ["rerun", "backfill"]) {
      const table = page.getByRole("table", { name: `Checks after the ${run}` });
      expect(await table.evaluate((t) => t.parentElement!.scrollWidth - t.parentElement!.clientWidth)).toBe(0);
      // A word is cut when its own range wraps onto a second line.
      const cut = await table.evaluate((t: HTMLTableElement) => {
        const walker = document.createTreeWalker(t.tBodies[0], NodeFilter.SHOW_TEXT);
        const found: string[] = [];
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (const word of node.textContent!.matchAll(/[^ -]+/g)) {
            const range = document.createRange();
            range.setStart(node, word.index);
            range.setEnd(node, word.index + word[0].length);
            if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) found.push(word[0]);
          }
        }
        return found;
      });
      expect(cut).toEqual([]);
    }
  });
}

test("the model, quality and totals tables stack without sideways scroll at 390 px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // The per-day readout is behind a disclosure.
  await page.locator("details").evaluateAll((all) => all.forEach((d) => ((d as HTMLDetailsElement).open = true)));
  for (const name of ["db.orders", "Rows and money by day of placement after the rerun (040_by_day)", "Rows and money by day of placement after the backfill (040_by_day)", "Totals in the target table"]) {
    const table = page.getByRole("table", { name });
    expect(await table.evaluate((t) => t.parentElement!.scrollWidth - t.parentElement!.clientWidth), name).toBe(0);
    // The block layout: each later cell shows its column's name.
    const label = await table.locator("tbody td").nth(1).evaluate((td) => getComputedStyle(td, "::before").content);
    expect(label, name).not.toBe("none");
  }
});

test("a stacked check value names its load at 390 px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const note = page.getByRole("table", { name: "Checks after the backfill" }).getByText("6 rows, all expected exclusions");
  // The column heads are not drawn on a phone.
  expect(await note.evaluate((e) => getComputedStyle(e.closest("td")!, "::before").content)).toContain("idempotent");
});

test("switching the load keeps the selected run", async ({ page }) => {
  await page.getByRole("button", { name: "Backfill", exact: true }).click();
  await page.getByRole("radio", { name: "idempotent load" }).click();
  await expect(page.getByRole("button", { name: "Backfill", exact: true })).toHaveAttribute("aria-current", "step");
  await expect(page.getByText("step 12 of 14").filter({ visible: true })).toBeVisible();
});

test("both size estimate tables show every column at 1440 px", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const tables = page.getByRole("table", { name: "Size estimate: quantity, calculation and result" });
  await expect(tables).toHaveCount(2);
  expect(await tables.evaluateAll((all) => all.map((t) => t.parentElement!.scrollWidth - t.parentElement!.clientWidth))).toEqual([0, 0]);
});
