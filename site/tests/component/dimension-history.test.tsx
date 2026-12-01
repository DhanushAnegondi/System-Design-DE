// M4 page parts. Expected values are worked out by hand from the claim sheet (content/claims/m4.md).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Estimate } from "@/components/page/estimate";
import { StepControls } from "@/components/proto/controls/step-controls";
import history from "@/components/stages/dimension-history";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const slug = "dimension-history";
const parts = history();

/** The text of each body row of every table one of the page's components draws. */
function rows(name: string) {
  const Part = parts.components![name] as ComponentType;
  const { container, unmount } = render(<Part />);
  const found = [...container.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));
  unmount();
  return found;
}

const shown = (name: string) => {
  const Part = parts.components![name] as ComponentType;
  const { container, unmount } = render(<Part />);
  const found = container.textContent!;
  unmount();
  return found;
};

const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));

describe("M4 dimension history", () => {
  it("is registered as a concept page in the modeling track", () => {
    const entry = pages.find((p) => p.slug === slug) as { kind: string; track?: string } | undefined;
    expect([entry?.kind, entry?.track]).toEqual(["concept", "modeling"]);
  });

  it("regroups the same five rides when the reader picks a type for the zone", () => {
    const Regroup = parts.components!.Regroup as ComponentType;
    const { container } = render(<Regroup />);
    const counts = () => [...container.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent));
    const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
    expect(screen.getAllByRole("radio")).toHaveLength(3); // HI-1
    expect(counts()).toEqual([["Old Town", "5", "zone"]]);
    pick("Add a version (type 2)");
    expect(counts()).toEqual([["Harbor", "2", "zone at ride start"], ["Old Town", "3", "zone at ride start"]]);
    pick("Keep previous (type 3)");
    expect(counts()).toEqual([["Old Town", "5", "current zone"], ["Harbor", "5", "previous zone"]]);
  });

  it("gives each station column one choice, five rows", () => {
    const found = rows("Choices");
    expect(found.map((r) => r.slice(0, 2))).toEqual([
      ["opening date", "fixed"],
      ["name", "type 1: overwrite"],
      ["capacity", "type 2: add a version"],
      ["zone", "type 2: add a version"],
      ["depot", "type 3: keep the previous"],
    ]);
  });

  it("shows that a second depot change loses the first depot", () => {
    expect(rows("Depot")).toEqual([["A, then B", "Depot B", "Depot A"], ["then C", "Depot C", "Depot B"]]);
  });

  it("shows every rerun outcome the run returned", () => {
    const found = Object.fromEntries([...rows("Reruns"), ...rows("Refusals")].map((r) => [r[0], r[1]]));
    expect(found["an older version of the station"]).toBe("stale");
    expect(found["the applied version again"]).toBe("duplicate");
    expect(found["same version, other content"]).toBe("conflict");
    expect(found["dated at the current version's start"]).toBe("late_change");
    expect(found["a ride already loaded at or after it"]).toBe("late_change");
    expect(found["lost reply, same batch sent again"]).toContain("nothing written");
    expect(found["delete, then an older change"]).toBe("applied, then stale");
    expect(found["ride after the delete"]).toBe("inactive, held");
    expect(found["opening date differs"]).toBe("applied, date kept and held");
  });

  it("shows the crash, the constraints and a ride that matches no row or two", () => {
    // The run dated the name correction at the ride's start; the load refuses any change at or before the version's start.
    expect(shown("Refusals")).toContain("A name correction dated at the loaded ride's start, after the current version's start, was applied");
    expect(shown("Crash")).toContain("1 version, source version 1, no batch recorded");
    const guards = Object.fromEntries(rows("Guards").map((r) => [r[0], r[1]]));
    expect(guards["a second current row"]).toContain("23505");
    expect(guards["an overlapping version"]).toContain("23P01");
    expect(guards["gap query on the loaded rows"]).toMatch(/^0 gaps/);
    expect(guards["a gap planted, then rolled back"]).toContain("07-09");
    // Two rides, two joined rows: the totals agree while one ride is lost and one doubled.
    expect(rows("Matches").map((r) => r.slice(0, 2))).toEqual([["A-none", "0"], ["B-two", "2"]]);
    expect(shown("Matches")).toContain("2 rows for 2 rides");
  });

  it("waits on the shared lock in both orders", () => {
    expect(rows("Lock")).toEqual([
      ["dimension load", "ride load", "applied", "Old Town"],
      ["ride load", "dimension load", "late_change", "Harbor"],
    ]);
  });

  it("answers the practice with the captured rows and the hand-worked totals", () => {
    expect(rows("Answer")).toEqual([
      ["06-01", "07-10", "Pier One", "20", "Harbor"],
      ["07-10", "07-20", "Pier One", "20", "Old Town"],
      ["07-20", "open", "Pier One", "24", "Old Town"],
    ]);
    expect(shown("Totals")).toContain("At ride time: Harbor 2, Old Town 3.");
    expect(shown("Totals")).toContain("By current zone: Old Town 5.");
  });

  it("supplies every value the practice asks for", () => {
    const mdx = readFileSync(join(process.cwd(), "src/content/concepts/dimension-history.mdx"), "utf8");
    const practice = mdx.slice(mdx.indexOf('data-section="practice"'), mdx.indexOf("<Reveal"));
    for (const value of ["2026-06-01", "06-01", "07-10", "07-15", "07-20", "Pier 1", "Pier One", "20", "24", "Harbor", "Old Town", "07-08 09:00", "07-09 23:59:59", "07-10 00:00:00", "07-12 09:00", "07-21 09:00"]) {
      expect(practice, value).toContain(value);
    }
  });

  it("names the three edge cases inside the question that asks about them", () => {
    const mdx = readFileSync(join(process.cwd(), "src/content/concepts/dimension-history.mdx"), "utf8");
    expect(mdx).toMatch(/question="3\. [^"]*back to A[^"]*empty to a value[^"]*before version 2 arrived[^"]*"/);
  });

  it("estimates rows and change rates from the stated assumptions", () => {
    // 800 + 800 x 2 x 5 = 8,800; 800 x 24 x 365 = 7,008,000; 50,000 / 30 = 1,666.67; 500,000,000 / 31,536,000 = 15.85.
    const { container } = render(<Estimate topic={slug} />);
    for (const value of ["8,800 rows", "7,008,000 rows/year", "1,666.67 events/day", "15.85 events/second", "assumed"]) {
      expect(container.textContent).toContain(value);
    }
  });

  it("closes the old version before the new one opens", () => {
    const { container } = render(
      <PlayerProvider id="m" trace={parts.trace}>
        <StepControls playerId="m" />
        {parts.stage}
      </PlayerProvider>,
    );
    expect(container.textContent).not.toMatch(/illustration|captured|simulated/i);
    expect(container.querySelector(".legend")!.textContent).toBe("Tinted: active in this step."); // step 1 writes nothing
    const versions = () => [...container.querySelectorAll("[data-version]")].map((g) => g.textContent);
    const rides = () => [...container.querySelectorAll("[data-ride]")].map((g) => g.textContent);
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(versions()).toEqual(["06-01 to open: Harbor"]);
    next(); // the batch arrives, nothing written yet
    expect(versions()).toEqual(["06-01 to open: Harbor"]);
    next();
    expect(versions()).toEqual(["06-01 to 07-10: Harbor"]);
    next();
    expect(versions()).toEqual(["06-01 to 07-10: Harbor", "07-10 to open: Old Town"]);
    expect(rides().every((r) => !r!.includes("Harbor") && !r!.includes("Old Town"))).toBe(true);
    next();
    expect(rides()).toEqual(["07-08 09:00 Harbor", "07-09 23:59:59 Harbor", "07-10 00:00:00 Old Town", "07-12 09:00 Old Town", "07-21 09:00 Old Town"]);
  });

  it("boards: the three types, then who writes what", () => {
    render(<>{parts.boards}</>);
    for (const value of ["Type 1", "Type 2", "Type 3", "Harbor", "Old Town"]) expect(panel()).toContain(value);
    open("One batch");
    for (const value of ["Extract job", "Dimension load", "dim_station"]) expect(panel()).toContain(value);
    open("Rides");
    for (const value of ["Ride ingest", "Ride load", "fct_ride"]) expect(panel()).toContain(value);
  });

  it("production board: every load edge has a job, and the dimension load runs before the ride load", () => {
    const { nodes, edges } = arch[slug];
    const jobs = new Set(["capture", "staging", "dimload", "ingest", "rideload", "stationsapi", "reportapi"]);
    expect(edges.filter((e) => e.kind === "data").length).toBeGreaterThan(0);
    // No store feeds a store: one end of every data edge is a job, or the app database's own change stream into Kafka.
    for (const e of edges.filter((e) => e.kind === "data")) {
      expect(jobs.has(e.from) || jobs.has(e.to), `${e.from}>${e.to}`).toBe(true);
    }
    expect(nodes.find((n) => n.id === "airflow")!.job).toMatch(/dimension load.*then the ride load/);
  });
});
