// P18 page parts: what the reader sees, against the hand-typed table in content/claims/p18.md.
import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/fan-in";
import { Arrivals, Breaks, EngineTraps, Engines, Estimate, PracticeAnswer, Race, Rules } from "@/components/stages/fan-in/data";
import { PublishCases } from "@/components/stages/fan-in/picker";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "fan-in";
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

describe("fan-in", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it.each([
    ["Wait for all", ["not published", "not published", "not published", "100 rides, 4 of 4 zones, complete"]],
    ["Partial at deadline", ["not published", "not published", "90 rides, 3 of 4 zones, partial, west missing", "100 rides, 4 of 4 zones, complete"]],
    [
      "First one",
      Array<string>(4).fill("20 rides, 1 of 4 zones, partial, north, south and west missing"),
    ],
  ])("walks %s from the first arrival to the late one", (rule, reports) => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p18" trace={trace}>
        <StepControls playerId="p18" />
        {stage}
      </PlayerProvider>,
    );
    fireEvent.click(screen.getByRole("radio", { name: rule }));
    const report = () => container.querySelector("[data-report]")!.getAttribute("data-report");
    const arrived = () => [...container.querySelectorAll("[data-arrived]")].map((n) => n.getAttribute("data-arrived")).sort();
    expect([report(), arrived()]).toEqual(["not published", []]);
    const expectedArrived = [["east"], ["east", "north", "south"], ["east", "north", "south"], ["east", "north", "south", "west"]];
    expectedArrived.forEach((zones, i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect([report(), arrived()], `step ${i + 1}`).toEqual([reports[i], zones]);
    });
    expect(container.querySelector("[data-simulated]")?.textContent).toBe("simulated");
  });

  it("lists the four zones with their rides and arrival times", () => {
    render(<Arrivals />);
    expect(rows("Ride day 26 November, in the order the zones arrive")).toEqual([
      ["east", "20", "06:10"],
      ["north", "40", "06:20"],
      ["south", "30", "06:40"],
      ["west", "10", "07:40"],
    ]);
  });

  it("names the four ways to wait with their Airflow rules", () => {
    render(<Rules />);
    const found = rows("Ways to wait");
    expect(found.map((r) => r[0])).toEqual(["Wait for all", "All finished", "First success", "First failure", "Our deadline"]);
    expect(found.slice(0, 4).map((r) => r[1].split(/[:,]/)[0])).toEqual(["all_success", "all_done", "one_success", "one_failed"]);
  });

  it("shows what the publish rule answers to retries, corrections and odd sets", () => {
    render(<PublishCases />);
    const choose = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Retries", "Corrections", "Missing zones"]);
    expect(rows("Retries and a crash")).toEqual([
      ["The 07:40 publish is tried again", "duplicate", "100"],
      ["The old 07:00 attempt arrives after 07:40", "stale", "100"],
      ["An older attempt number, same data", "stale", "100"],
      ["The 07:40 run dies before it commits", "crashed", "90"],
    ]);
    choose("Corrections");
    expect(rows("West sends a correction")).toEqual([
      ["West version 2 says 12 rides", "applied", "102"],
      ["West version 1 turns up after version 2", "stale", "102"],
      ["West version 2 again, now saying 11", "conflict", "102"],
    ]);
    choose("Missing zones");
    expect(rows("A new attempt with a different set of zones")).toEqual([
      ["Stored all four. New lacks west", "stale", "100"],
      ["Stored lacks west. New lacks east", "conflict", "90"],
      ["Stored lacks west. New: north, west", "conflict", "90"],
    ]);
  });

  it("tells the two-writer race", () => {
    render(<Race />);
    expect(body()).toContain("the 07:00 writer loses the compare, reads again and is refused as stale");
    expect(body()).toContain("100 rides");
  });

  it("marks the advanced branching function as public preview beside it", () => {
    render(<Engines />);
    const cell = rows("Waiting for many inputs in three engines").flat().find((c) => c.includes("SYSTEM$PREDECESSORS_STATE"))!;
    expect(cell).toContain("public preview");
    expect(body()).toContain("100 parent tasks");
    expect(body()).toContain("table.exec.source.idle-timeout");
    expect(body()).toContain("ToleratedFailurePercentage");
  });

  it("gives each engine trap a way to notice it and repair it", () => {
    render(<EngineTraps />);
    const found = rows("Traps inside the engines");
    expect(found.length).toBe(5);
    for (const row of found) expect(row.every((c) => c.length > 10), row[0]).toBe(true);
  });

  it("repairs each break on the board's own parts, cache included", () => {
    render(<Breaks />);
    const found = rows("What breaks on this board");
    expect(found.length).toBe(5);
    for (const row of found) expect(row.every((c) => c.length > 10), row[0]).toBe(true);
    expect(body()).toContain("cache");
    expect(body()).toContain("version 3");
  });

  it("states its assumption beside the late-day estimate", () => {
    render(<Estimate />);
    expect(rows("Estimated, assuming each input is on time 99 days in 100, independently")).toEqual([
      ["4", "96.1%", "14"],
      ["20", "81.8%", "66"],
      ["100", "36.6%", "231"],
    ]);
    expect(body()).toContain("3 first-level joins");
    expect(body()).toContain("1 final join");
  });

  it("works the practice answers", () => {
    const answer = (only: 1 | 2 | 3 | 4 | 5) => {
      cleanup();
      render(<PracticeAnswer only={only} />);
      return body();
    };
    expect(answer(1)).toContain("never runs");
    expect(answer(1)).toContain("upstream_failed");
    for (const text of ["01:05", "01:30", "02:40"]) expect(answer(2)).toContain(text);
    expect(answer(3)).toContain("3 of 5");
    expect(answer(3)).toContain("4 of 5");
    expect(answer(4)).toContain("stale");
    expect(answer(5)).toContain("5 of 5");
    expect(answer(5)).toContain("from a stated date");
  });

  it("draws the three ways and the application parts", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Wait for all", "Partial at deadline", "First one", "In production"]);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    expect(panel()).toContain("100 rides, complete");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Partial at deadline" })));
    expect(panel()).toContain("90 rides, labelled");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "First one" })));
    expect(panel()).toContain("two copies");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const part of ["Zone export jobs", "Zone files", "Load task", "Staging table", "Arrival log table", "Zone list table", "Join task", "City totals table", "Report API", "Cache", "Operations web app", "Alerting"]) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
  });

  it("puts the real writer on every production arrow into a store, and keeps the label through the cache", () => {
    const { edges, nodes } = arch[SLUG];
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(edges.length).toBeGreaterThan(0);
    expect(into("files")).toEqual(["zones"]);
    expect(into("staging")).toEqual(["load"]);
    expect(into("arrivals")).toEqual(["load"]);
    expect(into("join")).toEqual(["arrivals", "registry", "staging"]);
    expect(into("totals")).toEqual(["join"]);
    expect(into("cache")).toEqual(["api"]);
    expect(into("api")).toEqual(["totals"]);
    expect(into("alert")).toEqual(["arrivals", "registry", "totals"]);
    const job = (id: string) => nodes.find((n) => n.id === id)!.job;
    expect(job("cache")).toMatch(/missing zones/);
    expect(job("cache")).toMatch(/assumed 5 minutes/);
    expect(job("join")).toMatch(/Every 5 minutes/);
    // The API has no road to the zone list, so the missing zones must be stored with the totals.
    expect(job("totals")).toMatch(/zones included and missing/);
    expect(job("alert")).toMatch(/listed zone with no ready entry/);
    expect(job("arrivals")).toMatch(/keeps the last good entry/i);
  });

  // Batch 12 fix pass (results/batch12/fix/p18.md).
  it("freezes a published day's zone list and says what stays partial", () => {
    render(<PracticeAnswer only={5} />);
    expect(body()).toContain("stays at 4 of 5, partial, central missing");
    expect(body()).toContain("not yet published");
    expect(arch[SLUG].nodes.find((n) => n.id === "registry")!.job).toMatch(/frozen when that day is first published/);
    expect(readFileSync("src/content/concepts/fan-in.mdx", "utf8")).toMatch(/future, unpublished days/);
  });

  it("compares the published zone versions with the latest ready ones", () => {
    const job = (id: string) => arch[SLUG].nodes.find((n) => n.id === id)!.job;
    expect(job("join")).toMatch(/newer ready version, even of a zone already included/);
    expect(job("totals")).toMatch(/each zone's version and outcome/);
    expect(job("alert")).toMatch(/compares .* with the latest ready version/);
    render(<Breaks />);
    const stopped = rows("What breaks on this board").find((r) => r[0] === "The join stops")!;
    expect(stopped[1]).toContain("newer ready version");
    expect(stopped[2]).toContain("no zone is ready");
  });

  it("holds a conflicting resend at the arrival log, so other zones still publish", () => {
    render(<Breaks />);
    const resend = rows("What breaks on this board").find((r) => r[0] === "Resend differs")!;
    expect(resend[1]).toContain("arrival log says conflict");
    expect(resend[2]).toContain("other zones still publish");
    expect(arch[SLUG].nodes.find((n) => n.id === "arrivals")!.job).toMatch(/held as a conflict/);
  });

  it("does not promise a first-success join a single input", () => {
    render(<PracticeAnswer only={2} />);
    expect(body()).toContain("only ready zone");
    expect(body()).not.toContain("with that input only");
  });

  it("does not use the banned word", () => {
    render(<EngineTraps />);
    expect(body()).not.toMatch(/quiet/i);
    expect(readFileSync("src/content/concepts/fan-in.mdx", "utf8")).not.toMatch(/quiet/i);
  });
});
