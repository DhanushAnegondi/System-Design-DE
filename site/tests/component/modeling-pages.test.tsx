// M1 and M2 page parts. Expected values are worked out by hand from the claim sheets (content/claims/m1.md, m2.md).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Estimate } from "@/components/page/estimate";
import { StepControls } from "@/components/proto/controls/step-controls";
import grain from "@/components/stages/grain-and-fact-types";
import normalization from "@/components/stages/source-models-and-normalization";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

type Parts = ReturnType<typeof normalization>;

const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));

/** What `read` sees before the first step and after each press of next. */
function walk<T>({ trace, stage }: Parts, steps: number, read: (container: HTMLElement) => T) {
  const { container } = render(
    <PlayerProvider id="m" trace={trace}>
      <StepControls playerId="m" />
      {stage}
    </PlayerProvider>,
  );
  const seen = [read(container)];
  for (let i = 0; i < steps; i++) {
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    seen.push(read(container));
  }
  return seen;
}

/** The text of each body row of one of the page's tables. */
function rows(parts: Parts, name: string) {
  const Table = parts.components![name] as ComponentType;
  const { container, unmount } = render(<Table />);
  const found = [...container.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));
  unmount();
  return found;
}

const text = (node: ReactNode) => render(<>{node}</>).container.textContent!;

describe.each(["source-models-and-normalization", "grain-and-fact-types"])("%s", (slug) => {
  it("is registered as a concept page in the modeling track", () => {
    const entry = pages.find((p) => p.slug === slug) as { kind: string; track?: string } | undefined;
    expect([entry?.kind, entry?.track]).toEqual(["concept", "modeling"]);
  });
});

describe.each([["source-models-and-normalization", normalization], ["grain-and-fact-types", grain]] as const)("%s walkthrough", (_, parts) => {
  it("carries no data label: its values are from a run", () => {
    const [shown] = walk(parts(), 0, (c) => c.textContent!);
    expect(shown).not.toMatch(/illustration|captured|simulated/i);
  });
});

describe("M1 source models and normalization", () => {
  it("shows the three failures of the one wide sheet, then who writes which copy", () => {
    render(<>{normalization().boards}</>);
    // Two rides start at ST-11 and only one got the new name; the new station has no ride id; the member leaves the sheet.
    for (const value of ["R-0001", "Tanner Gate", "R-0002", "Tanner Yard", "23502", "M-039"]) expect(panel()).toContain(value);
    open("Write and read copies");
    for (const value of ["App", "Load job", "dim_station"]) expect(panel()).toContain(value);
  });

  it("walks the split: each column leaves the sheet for the table its key names", () => {
    const where = (c: HTMLElement) =>
      Object.fromEntries([...c.querySelectorAll("[data-col]")].map((g) => [g.getAttribute("data-col")!, g.getAttribute("data-table")!]));
    const [sheet, stations, members, bikes, copy] = walk(normalization(), 4, where);
    expect(Object.values(sheet).filter((t) => t === "ride_sheet")).toHaveLength(20);
    expect([stations.start_station_name, stations.start_zone_id, stations.start_zone, stations.member_email]).toEqual(["stations", "stations", "zones", "ride_sheet"]);
    expect([members.member_email, members.plan_id, members.plan_name, members.plan_monthly_fee, members.bike_type]).toEqual(["members", "members", "plans", "plans", "ride_sheet"]);
    expect(Object.keys(bikes).filter((c) => bikes[c] === "rides").sort()).toEqual(
      ["bike_id", "end_station_id", "fare", "member_id", "ride_id", "start_station_id", "started_at", "ended_at"].sort(),
    );
    expect(bikes.bike_type).toBe("bikes");
    expect(Object.values(bikes)).not.toContain("dim_station");
    expect(Object.values(copy).filter((t) => t === "dim_station")).toHaveLength(5);
  });

  it("shows the captured rows: the rename, the two totals and the broken join", () => {
    const parts = normalization();
    expect(rows(parts, "Renamed")).toEqual([["R-0001", "ST-11", "Tanner Gate"], ["R-0002", "ST-11", "Tanner Yard"]]);
    expect(rows(parts, "Revenue")).toEqual([["Z-1", "88", "143.00"], ["Z-2", "87", "228.00"], ["Z-3", "44", "149.25"]]);
    expect(rows(parts, "NameJoin")).toEqual([["Z-1", "88", "110", "143.00", "198.00"], ["Z-2", "87", "109", "228.00", "261.00"], ["Z-3", "44", "44", "149.25", "149.25"]]);
  });

  it("estimates the copied name and the rename from the stated assumptions", () => {
    // 10,000,000 rides x 20 bytes = 200,000,000 bytes; 10,000,000 / 800 stations = 12,500 rows.
    const shown = text(<Estimate topic="source-models-and-normalization" />);
    expect(shown).toContain("200 MB");
    expect(shown).toContain("12,500 rows");
    expect(shown).toContain("assumed");
  });
});

describe("M2 grain and fact types", () => {
  it("adds one kind of row per event and updates the repair row in place", () => {
    const state = (c: HTMLElement) =>
      Object.fromEntries(
        [...c.querySelectorAll("[data-fact]")].map((g) => [g.getAttribute("data-fact")!, [...g.querySelectorAll("[data-row]")].map((r) => r.textContent!)]),
      );
    const seen = walk(grain(), 5, state);
    const counts = seen.map((s) => [s.fct_ride.length, s.fct_station_day.length, s.fct_bike_repair.length, s.fct_dock_turnaway.length]);
    expect(counts).toEqual([[0, 0, 0, 0], [1, 0, 0, 0], [1, 2, 0, 0], [1, 2, 1, 0], [1, 2, 1, 0], [1, 2, 1, 1]]);
    expect(seen[1].fct_ride[0]).toContain("R-0001");
    expect(seen[1].fct_ride[0]).toContain("2.35");
    // The step is the ride's end: the captured ended_at, 06:52, never its 06:15 start.
    expect(seen[1].fct_ride[0]).toContain("ends 06:52");
    expect(seen[1].fct_ride[0]).not.toContain("06:15");
    for (const row of seen[2].fct_station_day) expect(row).toMatch(/station key \d/);
    expect(seen[3].fct_bike_repair[0]).toContain("RP-900");
    expect(seen[3].fct_bike_repair[0]).toContain("empty");
    expect(seen[4].fct_bike_repair[0]).toContain("11:00");
    expect(seen[4].fct_bike_repair[0]).not.toContain("empty");
    expect(seen[5].fct_dock_turnaway[0]).toContain("schematic");
  });

  it("shows the fan-out and the reload on its boards", () => {
    render(<>{grain().boards}</>);
    expect(panel()).toContain("station per night");
    expect(panel()).toContain("station key 1: 3 bikes");
    open("Join and count twice");
    // Bike 21: 7 rides and 29.93 become 14 rows and 59.86 after joining its two repairs.
    for (const value of ["29.93", "14", "59.86"]) expect(panel()).toContain(value);
    open("Reload a night");
    for (const value of ["applied", "stale", "conflict"]) expect(panel()).toContain(value);
  });

  it("averages per station with observed nights, and a missing night is not zero", () => {
    const parts = grain();
    expect(rows(parts, "Averages")[0]).toEqual(["ST-01", "14 of 14", "4.36"]);
    expect(rows(parts, "Averages")).toHaveLength(5);
    // ST-02 reads 37 over 14 nights; without its last reading of 4 it reads 33 over 13.
    expect(rows(parts, "Missing")).toEqual([["all 14 nights", "14 of 14", "37", "2.64"], ["last night removed", "13 of 14", "33", "2.54"]]);
  });

  it("labels the midnight rows as a sample and the turn-away as a row without measures", () => {
    const [, , midnight] = walk(grain(), 2, (c) => c.querySelector('[data-fact="fct_station_day"]')!.textContent!);
    expect(midnight).toContain("sample rows");
    cleanup();
    const [start] = walk(grain(), 0, (c) => c.querySelector('[data-fact="fct_dock_turnaway"]')!.textContent!);
    expect(start).toContain("transaction, no measures");
  });

  it("answers all eight averages: five in the table, the other three with the practice answer", () => {
    const Rest = grain().components!.RestAverages as ComponentType;
    const shown = text(<Rest />);
    for (const value of ["ST-06 3.64", "ST-07 0.36", "ST-08 2.50", "14 of 14"]) expect(shown).toContain(value);
  });

  it("estimates the row counts of a year from the stated assumptions", () => {
    // 20,000 x 365 = 7,300,000; 800 x 365 = 292,000; 800 x 24 x 365 = 7,008,000.
    const shown = text(<Estimate topic="grain-and-fact-types" />);
    for (const value of ["7,300,000 rows", "292,000 rows", "7,008,000 rows"]) expect(shown).toContain(value);
  });
});
