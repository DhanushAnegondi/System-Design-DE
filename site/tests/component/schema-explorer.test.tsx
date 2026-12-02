// The ported atlas schema explorer on the captured bike-share model. Expected counts are read off the capture by hand.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bikeShareSchema } from "@/components/schema/bike-share";
import { layoutSchema } from "@/components/schema/layout";
import { routeSchema } from "@/components/schema/route/edges";
import { dist, len, sample } from "@/components/schema/route/geom";
import { rowY } from "@/components/schema/boxes";
import { schemaBoxes, schemaLinks, tablesOf } from "@/components/schema/boxes";
import type { SchemaModel } from "@/components/schema/model";
import { SchemaExplorer } from "@/components/schema/schema-explorer";

const media = (phone: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({
  matches: query.includes("max-width") && phone, addEventListener() {}, removeEventListener() {},
}));
beforeEach(() => {
  media(false);
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const box = (name: string) => document.querySelector<HTMLElement>(`.sx-table[data-table="${name}"]`)!;
const cols = (name: string) => [...box(name).querySelectorAll("[data-col]")].map((c) => c.getAttribute("data-col"));
const edges = () => [...document.querySelectorAll("path.sx-line")];

describe("schema explorer, flat view", () => {
  it("draws a card per table with its name, table name, column count, kind, key tags and the rest folded", () => {
    render(<SchemaExplorer model={bikeShareSchema} />);
    expect(document.querySelectorAll(".sx-table")).toHaveLength(6);
    const ride = within(box("fct_ride"));
    for (const text of ["Ride", "fct_ride", "11 cols", "Transaction fact"]) expect(ride.getByText(text)).toBeTruthy();
    expect(cols("fct_ride")).toEqual(["ride_id", "start_date_key", "member_key", "bike_key", "start_station_key", "end_station_key"]);
    expect(box("fct_ride").getAttribute("aria-label")).toContain("Transaction fact");
    expect(box("fct_ride").querySelector('[data-col="ride_id"] .sx-badge')!.textContent).toBe("PK");
    expect(box("fct_ride").querySelector('[data-col="bike_key"] .sx-badge')!.textContent).toBe("FK");
    expect(cols("dim_station")).toEqual(["station_key", "station_id"]);
    fireEvent.click(within(box("dim_station")).getByRole("button", { name: "+ 7 more" }));
    expect(cols("dim_station")).toHaveLength(9);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("draws one curved crow's-foot line per joined pair and counts a double join", () => {
    render(<SchemaExplorer model={bikeShareSchema} />);
    expect(edges().map((e) => e.getAttribute("data-edge")).sort()).toEqual([
      "fct_bike_repair>dim_bike", "fct_bike_repair>dim_station",
      "fct_ride>dim_bike", "fct_ride>dim_date", "fct_ride>dim_member", "fct_ride>dim_station",
    ]);
    for (const e of edges()) expect(e.getAttribute("d")).toContain("C");
    expect(document.querySelectorAll("path.sx-mark")).toHaveLength(6);
    expect(document.querySelector('path[data-edge="fct_ride>dim_station"]')!.getAttribute("data-cols")).toBe("start_station_key,end_station_key");
    expect(screen.getByRole("button", { name: /2 keys from fct_ride to dim_station/ })).toBeTruthy();
  });

  it("places every table clear of the others", () => {
    const boxes = schemaBoxes(tablesOf(bikeShareSchema, "flat", new Set()), bikeShareSchema.mainFact);
    const pos = layoutSchema(boxes, schemaLinks(boxes), bikeShareSchema.mainFact);
    const rects = boxes.map((b) => ({ ...pos[b.id], w: b.w, h: b.h }));
    expect(rects).toHaveLength(6);
    for (const [i, a] of rects.entries()) for (const b of rects.slice(i + 1)) {
      expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    }
  });

  it("starts on the core: modules off, flat dimensions", () => {
    render(<SchemaExplorer model={bikeShareSchema} />);
    for (const name of ["Billing", "Maintenance", "Dock sensors"]) expect(screen.getByRole("switch", { name }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("button", { name: "Flat (star)" }).getAttribute("aria-pressed")).toBe("true");
    expect(box("fct_charge")).toBeNull();
    expect(box("dim_zone")).toBeNull();
  });

  it("adds a module's tables and its column on a core table, with sample values under the right headers", () => {
    render(<SchemaExplorer model={bikeShareSchema} />);
    fireEvent.click(box("fct_ride"));
    const [head, first] = within(within(screen.getByRole("dialog")).getByRole("table", { name: "Sample rows of fct_ride" })).getAllByRole("row");
    expect(first.children).toHaveLength(head.children.length);
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("switch", { name: "Billing" }));
    expect(box("fct_charge")).not.toBeNull();
    expect(cols("fct_ride")).toContain("payment_method_key");
    expect(edges().map((e) => e.getAttribute("data-edge"))).toContain("fct_ride>dim_payment_method");
    fireEvent.click(screen.getByRole("button", { name: "All on" }));
    expect(document.querySelectorAll(".sx-table")).toHaveLength(11);
  });

  it("splits the zone and the part category out in the normalized view", () => {
    render(<SchemaExplorer model={bikeShareSchema} />);
    fireEvent.click(screen.getByRole("button", { name: "Normalized (snowflake)" }));
    expect(edges().map((e) => e.getAttribute("data-edge"))).toContain("dim_station>dim_zone");
    expect(box("dim_part_category")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Maintenance" }));
    expect(edges().map((e) => e.getAttribute("data-edge"))).toContain("dim_part>dim_part_category");
  });

  it("packs every module round the star, so a 974 by 710 canvas still reads", () => {
    const on = new Set(bikeShareSchema.modules.map((m) => m.id));
    for (const mode of ["flat", "normalized"] as const) {
      const boxes = schemaBoxes(tablesOf(bikeShareSchema, mode, on), bikeShareSchema.mainFact);
      const pos = layoutSchema(boxes, schemaLinks(boxes), bikeShareSchema.mainFact);
      const rects = boxes.map((b) => ({ ...pos[b.id], w: b.w, h: b.h }));
      for (const [i, a] of rects.entries()) for (const b of rects.slice(i + 1)) {
        expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
      }
      const span = (at: "x" | "y", size: "w" | "h") => Math.max(...rects.map((r) => r[at] + r[size])) - Math.min(...rects.map((r) => r[at]));
      expect(Math.min(918 / span("x", "w"), 654 / span("y", "h"))).toBeGreaterThanOrEqual(0.55);
    }
  });

  // box geometry, for every set of modules in both modes: a thread may cross a thread, never a table, and never loops
  it("routes every thread past no table and without a loop", () => {
    const ids = bikeShareSchema.modules.map((m) => m.id);
    const bad: string[] = [];
    for (let set = 0; set < 1 << ids.length; set++) for (const mode of ["flat", "normalized"] as const) {
      const on = new Set(ids.filter((_, i) => set & (1 << i)));
      const hub = bikeShareSchema.mainFact;
      const boxes = schemaBoxes(tablesOf(bikeShareSchema, mode, on), hub);
      const links = schemaLinks(boxes);
      const pos = layoutSchema(boxes, links, hub, bikeShareSchema.slots);
      const rects = boxes.map((b) => ({ id: b.id, ...pos[b.id], w: b.w, h: b.h }));
      for (const [i, a] of rects.entries()) for (const b of rects.slice(i + 1)) {
        if (!(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y)) bad.push(`${mode} ${[...on]} ${a.id} overlaps ${b.id}`);
      }
      const routes = routeSchema(rects, links, (_, row) => rowY(row), { hub, ring: new Set(links.filter((l) => l.source === hub).map((l) => l.target)) });
      for (const r of routes) {
        const pts = sample(r.segs, 3);
        const behind = rects.filter((t) => pts.some((p) => p.x > t.x + 1 && p.x < t.x + t.w - 1 && p.y > t.y + 1 && p.y < t.y + t.h - 1));
        const loop = len(pts) > 1.35 * dist(r.a, r.b) + 80;
        if (!r.drawn || behind.length || loop) bad.push(`${mode} [${[...on]}] ${r.id}${behind.length ? ` behind ${behind.map((t) => t.id)}` : ""}${loop ? ` loops ${Math.round(len(pts))}/${Math.round(dist(r.a, r.b))}` : ""}${r.drawn ? "" : " not drawn"}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("marks each module with its own colour, an icon and its name", () => {
    render(<SchemaExplorer model={bikeShareSchema} />);
    const colours = ["Billing", "Maintenance", "Dock sensors"].map((name) => {
      const chip = screen.getByRole("switch", { name });
      expect(chip.querySelector("svg")).not.toBeNull();
      return chip.style.getPropertyValue("--mbc");
    });
    expect(colours).toEqual(["var(--mod-billing)", "var(--mod-maintenance)", "var(--mod-docks)"]);
    fireEvent.click(screen.getByRole("button", { name: "All on" }));
    expect(box("fct_charge").style.getPropertyValue("--mbc")).toBe("var(--mod-billing)");
    expect(box("fct_charge").querySelector('svg[aria-label="Billing module"]')).not.toBeNull();
    expect(box("fct_ride").style.getPropertyValue("--mbc")).toBe("");
    expect(within(box("fct_bike_repair")).getByText("Accumulating snapshot")).toBeTruthy();
    expect(within(box("fct_station_day")).getByText("Station day")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Bus matrix" }));
    const group = [...document.querySelectorAll<HTMLElement>(".sx-bm-group")].find((g) => g.textContent!.startsWith("Maintenance"))!;
    expect(group.style.getPropertyValue("--mbc")).toBe("var(--mod-maintenance)");
    expect(group.querySelector("svg")).not.toBeNull();
  });

  it("offers zoom, fit and reset, and focus fades what the fact does not touch", () => {
    render(<SchemaExplorer model={bikeShareSchema} />);
    for (const name of ["Zoom out", "Zoom in", "Fit", "Reset"]) expect(screen.getByRole("button", { name })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Focus: None" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Bike repair/ }));
    const faded = [...document.querySelectorAll<HTMLElement>(".sx-table")].filter((t) => t.style.opacity === "0.25").map((t) => t.dataset.table).sort();
    expect(faded).toEqual(["dim_date", "dim_member", "fct_ride"]);
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByRole("button", { name: "Focus: None" })).toBeTruthy();
  });

  it("opens grain, columns and sample rows from a table, and Escape closes it", () => {
    render(<SchemaExplorer model={bikeShareSchema} />);
    fireEvent.click(box("fct_ride"));
    const sheet = within(screen.getByRole("dialog"));
    expect(sheet.getByText("One row per completed ride, dated by its start time.")).toBeTruthy();
    expect(sheet.getByText("180")).toBeTruthy();
    expect(sheet.queryByText("payment_method_key")).toBeNull();
    expect(within(sheet.getByRole("table", { name: "Columns of fct_ride" })).getAllByRole("row")).toHaveLength(12);
    expect(within(sheet.getByRole("table", { name: "Sample rows of fct_ride" })).getAllByRole("row")).toHaveLength(6);
    expect(sheet.getByText("R-0001")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows the same joins as a bus matrix", () => {
    render(<SchemaExplorer model={bikeShareSchema} />);
    fireEvent.click(screen.getByRole("button", { name: "Bus matrix" }));
    const marks = [...document.querySelectorAll(".sx-bm-mark")];
    expect(marks).toHaveLength(6);
    fireEvent.click(screen.getByRole("switch", { name: "Dock sensors" }));
    expect(document.querySelector('.sx-bm-mark[data-fact="fct_station_day"][data-dim="dim_date"]')).not.toBeNull();
    expect(document.querySelector('.sx-bm-mark[data-fact="fct_ride"][data-dim="dim_station"]')!.getAttribute("data-keys")).toBe("2");
    expect(document.querySelector('.sx-bm-mark[data-fact="fct_bike_repair"][data-dim="dim_date"]')).toBeNull();
  });
});

// A made-up model, never shown on a page: it proves the switches appear once the capture carries the data.
const col = (name: string, keys: string[] = [], references?: string) => ({ name, type: "int", keys, references });
const richer: SchemaModel = {
  name: "Test model",
  mainFact: "fct_a",
  modules: [{ id: "pay", name: "Payments", blurb: "money" }],
  tables: [
    { name: "fct_a", kind: "Fact", columns: [col("a_id", ["PK"]), col("shop_key", ["FK"], "dim_shop")], sampleRows: [], rowCount: 0 },
    { name: "dim_shop", kind: "Dimension", columns: [col("shop_key", ["PK"]), col("city")], sampleRows: [], rowCount: 0 },
    { name: "fct_pay", kind: "Fact", module: "pay", columns: [col("pay_id", ["PK"]), col("shop_key", ["FK"], "dim_shop")], sampleRows: [], rowCount: 0 },
  ],
  snowflake: [
    { name: "dim_shop", kind: "Dimension", columns: [col("shop_key", ["PK"]), col("city_key", ["FK"], "dim_city")], sampleRows: [], rowCount: 0 },
    { name: "dim_city", kind: "Outrigger", columns: [col("city_key", ["PK"])], sampleRows: [], rowCount: 0 },
  ],
};

describe("schema explorer, once the data carries modules and a snowflake", () => {
  it("turns a module's tables on and off from its chip", () => {
    render(<SchemaExplorer model={richer} />);
    expect(box("fct_pay")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Payments" }));
    expect(box("fct_pay")).not.toBeNull();
    expect(edges()).toHaveLength(2);
  });

  it("switches between flat and normalized dimensions", () => {
    render(<SchemaExplorer model={richer} />);
    expect(box("dim_city")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Normalized (snowflake)" }));
    expect(box("dim_city")).not.toBeNull();
    expect(edges().map((e) => e.getAttribute("data-edge"))).toContain("dim_shop>dim_city");
  });
});

describe("schema explorer on a phone", () => {
  it("has its own composition: grouped table list, a focus select and the bus matrix", () => {
    media(true);
    render(<SchemaExplorer model={bikeShareSchema} />);
    expect(document.querySelector(".react-flow")).toBeNull();
    expect(screen.getAllByRole("heading", { level: 4 }).map((h) => h.textContent)).toEqual(["Facts", "Dimensions"]);
    expect(document.querySelectorAll(".sx-row")).toHaveLength(6);
    fireEvent.change(screen.getByLabelText("Focus"), { target: { value: "fct_bike_repair" } });
    expect([...document.querySelectorAll<HTMLElement>(".sx-row")].map((r) => r.dataset.table).sort()).toEqual(["dim_bike", "dim_station", "fct_bike_repair"]);
    expect(screen.getByRole("button", { name: "Bus matrix" })).toBeTruthy();
  });
});
