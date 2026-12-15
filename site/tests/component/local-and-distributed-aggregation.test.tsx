// P14 page parts: what the reader sees, against values worked out by hand from content/claims/p14.md.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/local-and-distributed-aggregation";
import { Averages, Estimate, Inputs, PracticeAnswer, Riders, Split } from "@/components/stages/local-and-distributed-aggregation/data";
import { Ways } from "@/components/stages/local-and-distributed-aggregation/picker";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "local-and-distributed-aggregation";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

/** Each body row of the named table as its cells' text. */
function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}
const body = () => document.body.textContent!;

describe("local and distributed aggregation", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("walks the sub-totals from the workers to the station tasks", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p14" trace={trace}>
        <StepControls playerId="p14" />
        {stage}
      </PlayerProvider>,
    );
    const seen = () => ({
      at: [...container.querySelectorAll("[data-chip]")].map((c) => c.getAttribute("data-at")),
      totals: [...container.querySelectorAll("[data-total]")].map((t) => t.textContent),
    });
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(seen()).toEqual({ at: [], totals: [] });
    next();
    expect(seen()).toEqual({ at: Array(8).fill("worker"), totals: [] });
    expect([...container.querySelectorAll("[data-chip]")].map((c) => c.textContent)).toEqual(["A: 3", "B: 1", "C: 1", "A: 2", "B: 2", "C: 1", "A: 4", "B: 1"]);
    next();
    expect(seen()).toEqual({ at: Array(8).fill("task"), totals: [] });
    next();
    expect(seen()).toEqual({ at: Array(8).fill("task"), totals: ["total 9", "total 4", "total 2"] });
  });

  it("shows which rides each worker holds", () => {
    render(<Inputs />);
    expect(rows("The fifteen rides, by the worker that reads them")).toEqual([
      ["worker 1", "A, A, A, B, C"],
      ["worker 2", "A, A, B, B, C"],
      ["worker 3", "A, A, A, A, B"],
    ]);
  });

  it("answers the same count three ways, with the rows that cross", () => {
    render(<Ways />);
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Send rows", "Sub-total first", "Already by station"]);
    const choose = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
    expect(rows("Send every ride")).toEqual([
      ["A", "9 ride rows", "9"],
      ["B", "4 ride rows", "4"],
      ["C", "2 ride rows", "2"],
    ]);
    expect(body()).toContain("Rows that cross: 15.");
    choose("Sub-total first");
    expect(rows("Send one sub-total per station and worker")).toEqual([
      ["A", "sub-totals 3, 2, 4", "9"],
      ["B", "sub-totals 1, 2, 1", "4"],
      ["C", "sub-totals 1, 1", "2"],
    ]);
    expect(body()).toContain("Rows that cross: 8.");
    choose("Already by station");
    expect(rows("Each worker already holds one whole station")).toEqual([
      ["A", "nothing", "9"],
      ["B", "nothing", "4"],
      ["C", "nothing", "2"],
    ]);
    expect(body()).toContain("Rows that cross: 0.");
  });

  it("shows the average of averages going wrong", () => {
    render(<Averages />);
    expect(rows("Station A fares in cents, by worker")).toEqual([
      ["worker 1", "3", "300", "100"],
      ["worker 2", "2", "400", "200"],
      ["worker 3", "4", "400", "100"],
    ]);
    expect(body()).toContain("Averaging the three averages gives 133.3 cents.");
    expect(body()).toContain("1,100 cents over 9 rides is 122.2 cents.");
  });

  it("shows distinct riders not adding up", () => {
    render(<Riders />);
    expect(rows("Riders who used station A, by worker")).toEqual([
      ["worker 1", "u1, u2, u3", "3"],
      ["worker 2", "u1, u4", "2"],
      ["worker 3", "u1, u2, u5, u5", "3"],
    ]);
    expect(body()).toContain("Adding the counts gives 8. Only 5 different riders used station A.");
  });

  it("splits a hot station two ways", () => {
    render(<Split />);
    expect(rows("Station A cut into two halves")).toEqual([
      ["by rider number", "3 + 6 = 9", "2 + 3 = 5"],
      ["by row position", "5 + 4 = 9", "5 + 3 = 8"],
    ]);
  });

  it("states its assumptions beside the estimate", () => {
    render(<Estimate />);
    // 1e9 x 100; 1,000 x 5,000 x 100; 1e11 / 200; 1e11 / 64e6.
    expect(body()).toMatch(/Estimated, assuming 1,000,000,000 rides, 100 bytes a moved row, 5,000 stations and 1,000 map tasks/);
    expect(body()).toContain("100 GB");
    expect(body()).toContain("5,000,000 sub-totals, 500 MB");
    expect(body()).toContain("10,000,000 riders");
    expect(body()).toContain("1,000,000,000 sub-totals");
    expect(body()).toContain("over 200 partitions gives 500 MB each on average");
    expect(body()).toContain("about 1,560 partitions");
  });

  it("works the practice answers", () => {
    const answer = (only: 1 | 2 | 3 | 4) => {
      cleanup();
      render(<PracticeAnswer only={only} />);
      return body();
    };
    expect(answer(1)).toContain("6 ride rows cross when every row is sent, and 4 sub-totals");
    expect(answer(2)).toContain("N: sum 60, average 20");
    expect(answer(2)).toContain("S: sum 60, average 20");
    expect(answer(2)).toContain("N gets 22.5 and S gets 22.5");
    expect(answer(3)).toContain("N has 2 riders (a, b), S has 2 (c, d)");
    expect(answer(3)).toContain("Adding the per-partition counts gives 3 for N and 3 for S");
    expect(answer(4)).toContain("No merge step is needed across partitions");
  });

  it("draws the three ways and the application parts", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Send rows", "Sub-total first", "Already by station", "In production"]);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    expect(panel()).toContain("15 ride rows");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Sub-total first" })));
    expect(panel()).toContain("8 sub-totals");
    expect(panel()).not.toContain("15 ride rows");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Already by station" })));
    expect(panel()).toContain("0 rows");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const part of ["Rider web app", "Ride API", "App database", "Ride-ends topic", "Export job", "Object storage", "Spark nightly job", "Warehouse", "Live counter app", "Counts database", "Reporting API", "Cache", "Operations web app", "Alerting"]) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
  });

  it("puts a writer on every production arrow into a store, and two reads on the reporting API", () => {
    const { edges } = arch[SLUG];
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(edges.length).toBeGreaterThan(0);
    expect(into("appdb")).toEqual(["rideapi"]);
    expect(into("topic")).toEqual(["rideapi"]);
    expect(into("files")).toEqual(["export"]);
    expect(into("warehouse")).toEqual(["spark"]);
    expect(into("counts")).toEqual(["counter"]);
    expect(into("cache")).toEqual(["reporting"]);
    expect(into("reporting")).toEqual(["counts", "warehouse"]);
  });
});
