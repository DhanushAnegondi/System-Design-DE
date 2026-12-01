// M7 page parts. Expected values are typed by hand from the claim sheet (content/claims/m7.md); buffer counts are
// the capture's.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Estimate } from "@/components/page/estimate";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/physical-layout-for-models";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const slug = "physical-layout-for-models";
const part = (name: string) => parts().components![name] as ComponentType;
const body = (table: HTMLElement) => [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));
const table = (caption: string | RegExp) => body(screen.getByRole("table", { name: caption }));

describe("M7 physical layout for models", () => {
  it("is registered as a concept page in the modeling track", () => {
    const entry = pages.find((p) => p.slug === slug) as { kind: string; track?: string } | undefined;
    expect([entry?.kind, entry?.track]).toEqual(["concept", "modeling"]);
  });

  it("lists the queries with their filter and the rides each answer covers", () => {
    const Queries = part("Queries");
    render(<Queries />);
    const rows = table("The queries to lay the table out for");
    expect(rows.map((r) => [r[1], r[3]])).toEqual([["one day of started_at", "1"], ["one month of started_at", "30"], ["member_key", "5"], ["none", "360"]]);
  });

  it("compares the three spellings of June: only the range narrows the months", () => {
    const Spellings = part("Spellings");
    const { container } = render(<Spellings />);
    expect(table("June written three ways")).toEqual([["range on started_at", "1", "2", "4"], ["to_char on started_at", "12", "13", "4"], ["month from dim_date", "12", "15", "6"]]);
    expect(container.textContent).toContain("to_char(f.started_at, 'YYYY-MM') = '2026-06'");
    expect(container.textContent).toContain("f.started_at >= '2026-06-01' AND f.started_at < '2026-07-01'");
  });

  it("steps the six queries and shows the months and buffers of the chosen layout", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p" trace={trace}>
        <StepControls playerId="p" />
        {stage}
      </PlayerProvider>,
    );
    const read = () => [...container.querySelectorAll("[data-month][data-read]")].map((m) => m.textContent);
    const said = () => container.querySelector("[data-said]")!.textContent!;
    const next = () => act(() => void fireEvent.click(screen.getByRole("button", { name: "next" })));
    const all = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const seen: [string[], string][] = [];
    for (let i = 0; i < 6; i++) {
      next();
      seen.push([read(), said()]);
    }
    expect(seen.map(([months]) => months)).toEqual([["Jun"], ["Jun"], all, all, all, all]);
    expect(seen.map(([, text]) => /(\d+) buffers?/.exec(text)![1])).toEqual(["1", "2", "13", "15", "12", "12"]);
    // No layout choice that shows the same plans as another.
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Monthly partitions", "One table"]);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "One table" })));
    expect(container.querySelectorAll("[data-month]").length).toBe(0);
    expect(said()).toContain("3 buffers");
  });

  it("shows the refused 2027 ride and the repeated ride ID on both layouts", () => {
    const Refused = part("Refused");
    const Repeated = part("Repeated");
    const refused = render(<Refused />).container.textContent!;
    expect(refused).toContain('no partition of relation "fct_ride" found for row');
    expect(refused).toContain("2027-01-01 08:00");
    cleanup();
    const repeated = render(<Repeated />).container.textContent!;
    expect(repeated).toContain('duplicate key value violates unique constraint "fct_ride_pkey"');
    expect(repeated).toContain("2 rows for ride r165");
  });

  it("walks the loader: what each message does to the ride and the key row", () => {
    const Loader = part("Loader");
    const { container } = render(<Loader />);
    const june = "v1, 2026-06-30 23:55, 3.00";
    const july = "v2, 2026-07-01 00:05, 3.00";
    expect(table("New and repeated messages")).toEqual([
      ["v1, June", "written", june, "v1 live"],
      ["v2, start moves to July", "written", july, "v2 live"],
      ["v2 again", "duplicate", july, "v2 live"],
      ["v2 with fare 9.00", "conflict", july, "v2 live"],
    ]);
    expect(table("Old, deleted and crashed messages")).toEqual([
      ["v1 again, late", "stale", july, "v2 live"],
      ["v3 delete", "written", "no row", "v3 deleted"],
      ["v2 after the delete", "stale", "no row", "v3 deleted"],
      ["v4, crash before commit", "rolled back", "no row", "v3 deleted"],
    ]);
    const sql = container.querySelector("pre")!.textContent!;
    expect(sql).not.toContain("%(");
    expect(sql).toContain("VALUES ('r900', 2, false)");
    expect(sql).toContain("WHERE ride_key.version < EXCLUDED.version");
    expect(sql).toContain("'2026-07-01 00:05:00'::timestamp::date, '2026-07-01 00:05:00', '3.00'");
  });

  it("estimates size and partition count from stated assumptions", () => {
    // 1,000,000 x 200 B = 200 MB; x 30 = 6 GB; x 365 = 73 GB; 500 x 365 = 182,500; 200 MB / 500 = 400 KB.
    const { container } = render(<Estimate topic={slug} />);
    for (const value of ["200 MB", "6 GB", "73 GB", "182,500 partitions", "400 KB", "assumed"]) expect(container.textContent).toContain(value);
  });

  it("opens on the three readers, then pruning, the correction and production boards", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    for (const value of ["Operations", "Finance", "Support", "member_key"]) expect(panel()).toContain(value);
    open("What is read");
    for (const value of ["1 of 12 months", "12 of 12 months"]) expect(panel()).toContain(value);
    open("A correction");
    for (const value of ["ride_key", "fct_ride", "r900"]) expect(panel()).toContain(value);
    open("In production");
    for (const value of ["web app", "Ride API", "PostgreSQL", "cache"]) expect(panel()).toContain(value);
  });

  it("draws the production flow with a writer on every edge into the fact", () => {
    const topic = arch[slug];
    const edges = topic.edges.map((e) => `${e.from}>${e.to}`);
    for (const edge of ["web>api", "api>appdb", "appdb>extract", "extract>staging", "staging>load", "load>fact", "maint>fact", "fact>check", "fact>apis", "apis>cache", "apis>dash", "support>apis"])
      expect(edges).toContain(edge);
    expect(topic.edges.filter((e) => e.to === "fact").map((e) => e.from).sort()).toEqual(["load", "maint"]);
    expect(topic.scale).not.toContain("not a run");
  });
});
