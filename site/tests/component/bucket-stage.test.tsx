import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlacementFlow } from "@/components/stages/iceberg-partition-evolution/placement";
import { delta, iceberg, kafka, spark } from "@/components/stages/iceberg-partition-evolution/scenes";
import data from "../../../data/iceberg-partition-evolution/derived/buckets.json";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const scene = iceberg(data);
const flow = (s = scene) => render(<PlacementFlow scene={s} />);
const press = (name: RegExp) => userEvent.click(screen.getByRole("button", { name }));
const box = (id: string) => document.querySelector<SVGElement>(`[data-box="${id}"]`)!;
const lanes = (n: number) => Array.from({ length: n }, (_, i) => Number(box(`p${i}`).dataset.rows));
const counts = (view: string) => data.views.find((v) => v.id === view)!.partitions.map((p) => p.rows);
const moving = () => document.querySelector("svg[data-moving]") !== null;
const motion = (reduce: boolean) =>
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: reduce && q.includes("reduced-motion"),
    addEventListener() {},
    removeEventListener() {},
  }));

describe("rows landing in partitions", () => {
  it("starts with all 300 orders in a table that shows real rows, and none in a partition", () => {
    flow();
    expect(Number(box("table").dataset.rows)).toBe(300);
    expect(lanes(4)).toEqual([0, 0, 0, 0]);
    const shown = [...box("table").querySelectorAll("[data-row]")].map((r) => r.getAttribute("data-row"));
    expect(shown.length).toBeGreaterThan(2);
    for (const row of shown) expect(data.orders.map((o) => o.join(" "))).toContain(row);
  });

  it("next empties the table into the computed bucket counts, and one customer stays together", async () => {
    flow();
    await press(/^next$/i);
    expect(Number(box("table").dataset.rows)).toBe(0);
    expect(box("table").querySelectorAll("[data-row]")).toHaveLength(0);
    expect(lanes(4)).toEqual(counts("customer-4"));
    const marked = [0, 1, 2, 3].map((i) => Number(box(`p${i}`).dataset.marked)).filter(Boolean);
    expect(marked).toEqual([12]);
  });

  it("then piles the status key into one hot bucket, and 8 buckets do not split it", async () => {
    flow();
    await press(/^next$/i);
    await press(/^next$/i);
    expect(lanes(4)).toEqual(counts("status-4"));
    await press(/^next$/i);
    expect(lanes(8)).toEqual(counts("status-8"));
    expect([...document.querySelectorAll("[data-hot]")].map((e) => e.getAttribute("data-box"))).toEqual(["p3"]);
    expect(document.body.textContent).toMatch(/255 orders.*hot/);
  });

  it("a step forward moves rows from the start state; back snaps", async () => {
    motion(false);
    flow();
    await press(/^next$/i);
    expect(moving()).toBe(true);
    expect(Number(box("table").dataset.rows)).toBeGreaterThan(0);
    await press(/^back$/i);
    expect(moving()).toBe(false);
    expect(Number(box("table").dataset.rows)).toBe(300);
  });

  it("shows the end state at once to a reader who asks for less motion", async () => {
    motion(true);
    flow();
    await press(/^next$/i);
    expect(moving()).toBe(false);
    expect(lanes(4)).toEqual(counts("customer-4"));
  });

  it("says whose hash the computed one is, with no data label", () => {
    flow();
    expect(document.querySelector("[data-simulated]")).toBeNull();
    expect(document.body.textContent).toMatch(/not Kafka's or Spark's hash/);
  });

  it.each([
    ["Kafka", kafka],
    ["Spark", spark],
    ["Delta", delta],
  ])("%s is labelled simulated and nothing else", (_, s) => {
    flow(s);
    expect(document.querySelector("[data-simulated]")!.textContent).toBe("simulated");
    expect(document.body.textContent).not.toMatch(/illustration|not run|captured/i);
  });

  it("draws every named row of an illustration inside the container its frame puts it in", async () => {
    flow(kafka);
    await press(/^next$/i);
    const at = Object.fromEntries(
      [...document.querySelectorAll<SVGElement>("[data-item]")].map((e) => [e.dataset.item, e.dataset.zone]),
    );
    expect(at).toEqual(kafka.frames[1].at);
  });

  it("a row that stays in its file does not move while the new rows are written", async () => {
    motion(false);
    flow(delta);
    for (let i = 0; i < 4; i++) await press(/^next$/i);
    const spot = () => document.querySelector('[data-item="r0"]')!.getAttribute("transform");
    expect(moving()).toBe(true);
    const during = spot();
    await press(/^back$/i);
    motion(true);
    await press(/^next$/i);
    expect(during).toBe(spot());
  });

  it("every frame of every scene places only items and zones that exist", () => {
    for (const s of [scene, kafka, spark, delta]) {
      const ids = new Set(s.items.map((i) => i.id));
      for (const frame of s.frames) {
        const zones = new Set(frame.zones.map((z) => z.id));
        for (const [item, zone] of Object.entries(frame.at)) {
          expect(ids.has(item), `${frame.id} ${item}`).toBe(true);
          expect(zones.has(zone), `${frame.id} ${zone}`).toBe(true);
        }
      }
    }
  });

  it("Kafka keeps send order inside a partition and a key stays put until a partition is added", () => {
    const [, , all, added] = kafka.frames;
    const order = (zone: string) => kafka.items.filter((i) => all.at[i.id] === zone).map((i) => i.label);
    expect(order("p0")).toEqual(["A1", "A2", "A3"]);
    expect(added.at["a4"]).not.toBe(all.at["a1"]);
  });
});
