// P30 page parts: what the reader sees, against values worked out by hand from the claim sheet.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/stalled-flow-sla-and-lag";
import { Deadlines, Estimate, LagByCheck, PracticeAnswer, PracticeRows, Stations, Waiting } from "@/components/stages/stalled-flow-sla-and-lag/data";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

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

const squeeze = (text: string) => text.replace(/[ \t]+/g, " ").trim();

describe("stalled flows, SLA and lag", () => {
  it("is registered as a pattern concept page", () => {
    expect(pages.find((p) => p.slug === "stalled-flow-sla-and-lag")?.kind).toBe("concept");
  });

  it("steps the seven checks, with the command's own columns and what each check says", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p30" trace={trace}>
        <StepControls playerId="p30" />
        {stage}
      </PlayerProvider>,
    );
    const said: string[] = [];
    const output: string[] = [];
    for (let i = 0; i < 7; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      said.push(container.querySelector("[data-said]")!.textContent!);
      output.push(squeeze(container.querySelector("[data-output]")!.textContent!));
    }
    expect(said).toEqual([
      "behind: none. silent: S4",
      "behind: p0, p1. silent: S1, S2, S3, S4",
      "behind: p0, p1. silent: S3, S4",
      "behind: none. silent: S4",
      "behind: none. silent: S3, S4",
      "behind: none. silent: S1, S2, S3, S4",
      "behind: p1. silent: S1, S2, S3, S4",
    ]);
    expect(output[1]).toBe("PARTITION CURRENT-OFFSET LOG-END-OFFSET LAG\n0 2 5 3\n1 1 2 1\n\nSTATE #MEMBERS\nEmpty 0");
    expect(output[3]).toBe("PARTITION CURRENT-OFFSET LOG-END-OFFSET LAG\n0 5 5 0\n1 2 2 0\n\nSTATE #MEMBERS\nStable 1");
    expect(output[6]).toBe("PARTITION CURRENT-OFFSET LOG-END-OFFSET LAG\n0 7 12 5\n1 2 3 1\n\nSTATE #MEMBERS\nEmpty 0");
  });

  it("lists lag, group and rows from healthy to a stopped source", () => {
    render(<LagByCheck />);
    expect(rows("Lag at each check, per partition")).toEqual([
      ["healthy", "08:00", "0, 0", "Stable, 1", "3"],
      ["consumer stopped", "08:10", "3, 1", "Empty, 0", "3"],
      ["rows saved, no commit", "08:11", "3, 1", "Empty, 0", "6"],
      ["consumer restarted", "08:11", "0, 0", "Stable, 1", "7"],
      ["source stopped", "08:40", "0, 0", "Stable, 1", "9"],
    ]);
  });

  it("shows that the count of records is not the waiting time", () => {
    render(<Waiting />);
    expect(rows("Check at 09:12")).toEqual([
      ["p0", "5", "09:11", "1 min", "no"],
      ["p1", "1", "08:42", "30 min", "yes"],
    ]);
  });

  it("finds the quiet station and the one that never sent", () => {
    render(<Stations />);
    expect(rows("Each expected station at 08:22")).toEqual([
      ["S1", "08:20", "2 min", "no"],
      ["S2", "08:21", "1 min", "no"],
      ["S3", "08:02", "20 min", "yes"],
      ["S4", "no row", "no event in table", "yes"],
    ]);
    expect(document.body.textContent).toContain("whole table is 1 min old");
  });

  it("judges each expected day at the time it was looked at", () => {
    render(<Deadlines />);
    expect(rows("Each result is due at 07:00 the next morning")).toEqual([
      ["16 November", "07:25", "06:50", "met"],
      ["17 November", "07:25", "07:20", "missed: late"],
      ["18 November", "07:05", "none", "missed: not there"],
      ["19 November", "06:30", "none", "pending"],
    ]);
    expect(document.body.textContent).toContain("only 16 and 17 November");
  });

  it("states its assumptions beside the estimated numbers", () => {
    render(<Estimate />);
    const text = document.body.textContent!;
    expect(text).toMatch(/Estimated, assuming/);
    // 200 a second for 10 minutes, cleared at 500 - 200 a second; a 5 minute limit checked each minute.
    expect(text).toContain("120,000 records");
    expect(text).toContain("400 seconds");
    expect(text).toContain("about 6 minutes");
  });

  it("supplies every practice value and the worked answer", () => {
    render(<PracticeRows />);
    expect(rows("Partitions at 08:00:00")).toEqual([
      ["p0", "500", "500", "none", "S2, S4"],
      ["p1", "410", "1,410", "07:59:30", "S1"],
      ["p2", "90", "92", "07:40:00", "S3"],
    ]);
    expect(rows("Newest event in the table")).toEqual([
      ["S1", "07:59:20"],
      ["S2", "07:50:00"],
      ["S3", "07:39:00"],
      ["S4", "none"],
    ]);
    cleanup();
    render(<PracticeAnswer only="lag" />);
    expect(rows("Lag and waiting time")).toEqual([
      ["p0", "0", "nothing waiting", "no"],
      ["p1", "1,000", "30 s", "no"],
      ["p2", "2", "20 min", "yes"],
    ]);
    cleanup();
    render(<PracticeAnswer only="stations" />);
    // S2 is exactly at the 10 minute limit, which is not over it.
    expect(rows("Stations by the table check")).toEqual([
      ["S1", "40 s", "no"],
      ["S2", "10 min", "no"],
      ["S3", "21 min", "yes"],
      ["S4", "no event in table", "yes"],
    ]);
    cleanup();
    render(<PracticeAnswer only="clear" />);
    expect(document.body.textContent).toContain("50 seconds");
    expect(document.body.textContent).toContain("grows by 10 records a second");
  });

  it("draws the three cases and the application parts", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    expect(panel()).toContain("5 records waiting");
    expect(panel()).toContain("waited 30 min");
    open("Written, not committed");
    expect(panel()).toContain("lag still 3 and 1");
    expect(panel()).toContain("7 rows, no duplicate");
    open("Zero lag, old table");
    expect(panel()).toContain("lag 0 and 0");
    expect(panel()).toContain("19 min old");
    expect(panel()).toContain("S4: no event in table");
    open("In production");
    expect(panel()).not.toContain("Not captured");
    for (const part of ["Docks, rider app", "Ride API", "App database", "Outbox relay", "Status consumer", "Station database", "Daily job", "Map API", "Status cache", "Map web app", "Monitor job", "Check results", "Alarm service", "On-call engineer"]) {
      expect(screen.getAllByRole("button", { name: new RegExp(`^${part}`) }).length, part).toBeGreaterThan(0);
    }
  });
});
