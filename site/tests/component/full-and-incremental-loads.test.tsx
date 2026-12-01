// P01 page parts: what the reader sees, against values worked out by hand from content/claims/p01.md.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/full-and-incremental-loads";
import {
  Conflicts, Differences, Estimate, FullRuns, LateRide, Outcomes, Paging, PracticeAnswer, PracticeRows, Reconcile, Replace, UpsertSql,
} from "@/components/stages/full-and-incremental-loads/data";
import { place, placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { reportingBoard } from "@/content/arch/full-and-incremental-loads";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";
import { auditTopic } from "../../scripts/board-audit";

const SLUG = "full-and-incremental-loads";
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

describe("full and incremental loads", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("steps seven runs with the watermark, the rows read and each outcome", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p01" trace={trace}>
        <StepControls playerId="p01" />
        {stage}
      </PlayerProvider>,
    );
    const marks: string[] = [];
    const read: string[] = [];
    for (let i = 0; i < 7; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      marks.push(container.querySelector("[data-mark]")!.textContent!);
      read.push([...container.querySelectorAll("[data-ride]")].map((li) => li.getAttribute("data-ride")).join(" "));
    }
    expect(marks).toEqual([
      "watermark: none to 09:20",
      "watermark: 09:20 to 10:02",
      "watermark: 10:02 to 10:04",
      "watermark: 10:04, unchanged",
      "watermark: 10:04, unchanged",
      "watermark: 10:04, unchanged",
      "watermark: 10:04, unchanged",
    ]);
    expect(read).toEqual([
      "r01:inserted r02:inserted r03:inserted",
      "r02:updated r03:duplicate r04:inserted",
      "r02:duplicate r04:duplicate r06:inserted",
      "",
      "r02:duplicate r04:duplicate r05:inserted r06:duplicate",
      "r02:duplicate r04:duplicate r05:duplicate r06:duplicate",
      "r01:duplicate r02:stale r03:duplicate",
    ]);
  });

  it("shows that a full load drops the deleted ride", () => {
    render(<FullRuns />);
    expect(rows("The copy after each full load")).toEqual([
      ["r01", "2.00", "gone"],
      ["r02", "3.00", "3.50"],
      ["r03", "4.00", "4.00"],
      ["r04", "not yet", "5.00"],
    ]);
  });

  it("says what a reader and a crash see during a replace", () => {
    render(<Replace />);
    expect(rows("What our run saw")).toEqual([
      ["Another session reads while the replace is open", "the 3 old rows"],
      ["The loader's session closes before commit", "the 3 old rows stay"],
      ["The extract has 0 rows", "refused"],
      ["The extract has 1 row", "refused"],
      ["An older snapshot, new to the table, reads after TRUNCATE and reload", "0 rows"],
    ]);
  });

  it("gives one example of each write outcome", () => {
    render(<Outcomes />);
    expect(rows("What the loader does with a ride it read")).toEqual([
      ["new ride ID", "r04, version 1", "inserted"],
      ["higher version", "r02, version 2 over 1", "updated"],
      ["same version, same content", "r03, version 1", "duplicate"],
      ["lower version", "r02, version 1 under 2", "stale"],
      ["same version, other content", "r03, fare 4.40 against 4.00", "conflict"],
    ]);
  });

  it("shows the upsert without placeholders or comments", () => {
    render(<UpsertSql />);
    expect(body()).toContain("WHERE t.version < excluded.version AND NOT t.is_deleted");
    expect(body()).not.toContain("%(");
    expect(body()).not.toContain("--");
  });

  it("shows which late ride the overlap finds and which it misses", () => {
    render(<LateRide />);
    expect(rows("Two rides that became visible late")).toEqual([
      ["r05 still being written", "09:52", "r05 not there"],
      ["r05 committed, no overlap", "10:04", "r05 missed"],
      ["r05 committed, 10 minute overlap", "09:54", "r05 found"],
      ["r07 committed, stamped 09:50", "09:54", "r07 missed"],
    ]);
  });

  it("shows the page edge that paging by time skips", () => {
    render(<Paging />);
    expect(rows("Pages of two rides, read after 10:10")).toEqual([
      ["time only", "r08, r09", "nothing"],
      ["time and ride ID", "r08, r09", "r10"],
    ]);
    expect(body()).toContain("r11");
  });

  it("compares key by key where both counts are six", () => {
    render(<Differences />);
    expect(rows("Where source and copy differ")).toEqual([
      ["r01", "no row", "2.00"],
      ["r03", "4.40", "4.00"],
      ["r07", "8.00", "no row"],
    ]);
    expect(body()).toContain("6 rows each");
  });

  it("lists what reconcile did and what a replay could not undo", () => {
    render(<Reconcile />);
    expect(rows("The first reconcile")).toEqual([
      ["r01", "marked deleted"],
      ["r07", "inserted"],
      ["r03", "conflict"],
      ["r02, r04, r05, r06", "duplicate"],
    ]);
    expect(rows("Old extracts applied after it")).toEqual([
      ["r01, version 1", "conflict"],
      ["r01, hand-made version 2", "conflict"],
      ["r02, version 1", "stale"],
      ["r03, version 1", "duplicate"],
    ]);
  });

  it("shows the conflicts table as a log where r03 appears twice", () => {
    render(<Conflicts />);
    expect(rows("The conflicts table after two reconciles and two replays").map((r) => [r[0], r[3]])).toEqual([
      ["r03", "reconcile"],
      ["r01", "load"],
      ["r01", "load"],
      ["r03", "reconcile"],
    ]);
    expect(body()).toContain("r03 is there twice");
  });

  it("states its assumptions beside the estimated numbers", () => {
    render(<Estimate />);
    // 10,000,000 x 200 bytes; 1% is 100,000 rows, x 200 bytes x 75/60.
    expect(body()).toMatch(/Estimated, assuming 10,000,000 rows of 200 bytes/);
    expect(body()).toContain("2 GB");
    expect(body()).toContain("25 MB");
  });

  it("supplies every practice value and the worked answer", () => {
    render(<PracticeRows />);
    expect(rows("Copy before the run, watermark 12:00")).toEqual([
      ["A", "1", "11:50"],
      ["B", "1", "11:58"],
      ["C", "1", "12:00"],
    ]);
    expect(rows("Source now, all committed")).toEqual([
      ["B", "2", "12:03"],
      ["C", "1", "12:00"],
      ["D", "1", "11:57"],
      ["E", "1", "11:54"],
      ["F", "1", "12:04"],
    ]);
    cleanup();
    render(<PracticeAnswer only="outcomes" />);
    expect(rows("Rows stamped after 11:55")).toEqual([
      ["B", "updated"],
      ["C", "duplicate"],
      ["D", "inserted"],
      ["F", "inserted"],
    ]);
    expect(body()).toContain("new watermark is 12:04");
    cleanup();
    render(<PracticeAnswer only="compare" />);
    expect(body()).toContain("Copy: A, B, C, D, F (5)");
    expect(body()).toContain("Source: B, C, D, E, F (5)");
    expect(body()).toContain("A should be marked deleted");
    expect(body()).toContain("E is missing");
    cleanup();
    render(<PracticeAnswer only="overlap" />);
    expect(body()).toContain("more than 6 minutes");
    expect(body()).toContain("at least 6");
  });

  it("draws the three cases, the reporting tab and the application parts", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Full load", "Late write", "Crash before commit", "Reporting", "In production"]);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    const open = (name: string) => act(() => void fireEvent.click(screen.getByRole("tab", { name })));
    expect(panel()).toContain("r02, r03, r04");
    open("Late write");
    expect(panel()).toContain("r05 missed");
    expect(panel()).toContain("r05 inserted");
    open("Crash before commit");
    expect(panel()).toContain("r04 5.50, mark 10:10");
    expect(panel()).toContain("r04 5.00, mark 10:04");
    // The finance report's parts are drawn on their own tab, so no production wire crosses the replication wire.
    open("Reporting");
    for (const node of reportingBoard.nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    open("In production");
    expect(panel()).not.toContain("Not captured");
    for (const part of ["Rider web app", "Ride API", "App database", "Replication", "Read replica", "Extract job", "Staging", "Load job", "Warehouse", "Reconcile job", "Check job", "Alerting"]) {
      expect(screen.getAllByRole("button", { name: new RegExp(`^${part}`) }).length, part).toBeGreaterThan(0);
    }
    for (const part of ["Reporting API", "Report cache", "Finance web app"]) expect(screen.queryAllByRole("button", { name: new RegExp(`^${part}`) }), part).toEqual([]);
  });

  // The Reporting API's wire crosses the replication wire on the production board, at both widths (DL-48).
  it.each([arch[SLUG], reportingBoard].flatMap((topic) => [false, true].map((narrow) => ({ topic, narrow }))))("draws no crossing, strike, shared head or near head, $topic.slug narrow=$narrow", ({ topic, narrow }) => {
    const a = auditTopic(topic, narrow, { place, placeTiers });
    expect([topic.slug, a.threw, a.routes, a.crossings, a.strikes, a.sharedHeads, a.nearHeads]).toEqual([topic.slug, null, topic.edges.length, [], [], [], []]);
  });

  it("draws every arrow once on a board: the reporting arrows on the reporting tab only", () => {
    const key = (e: { from: string; to: string }) => `${e.from}>${e.to}`;
    expect(reportingBoard.edges.map(key)).toEqual(["wh>report", "report>cache", "report>finance"]);
    expect(arch[SLUG].edges.map(key).filter((k) => reportingBoard.edges.map(key).includes(k))).toEqual([]);
    expect(arch[SLUG].nodes.map((n) => n.id).filter((id) => ["report", "cache", "finance"].includes(id))).toEqual([]);
    expect(archFaults(reportingBoard)).toEqual([]);
    expect(iconFaults(reportingBoard)).toEqual([]);
  });

  it("puts a service or job on every production arrow between two stores", () => {
    const { edges, nodes } = { nodes: [...arch[SLUG].nodes, ...reportingBoard.nodes], edges: [...arch[SLUG].edges, ...reportingBoard.edges] };
    const stores = ["db", "replica", "staging", "wh", "cache"];
    expect(stores.every((id) => nodes.some((n) => n.id === id))).toBe(true);
    expect(edges.length).toBeGreaterThan(0);
    expect(edges.filter((e) => stores.includes(e.from) && stores.includes(e.to))).toEqual([]);
  });
});
