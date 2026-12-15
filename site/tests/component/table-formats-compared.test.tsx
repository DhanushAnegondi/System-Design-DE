// A5 page parts: what the reader sees, against values worked out by hand from content/claims/a5.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/table-formats-compared";
import { STEPS } from "@/components/stages/table-formats-compared/scenes";
import { Choose, Compare, Failures, FollowUps, Sizing, Trap } from "@/components/stages/table-formats-compared/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "table-formats-compared";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const FILE = `src/content/concepts/${SLUG}.mdx`;
const mdx = () => readFileSync(join(process.cwd(), FILE), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const rows = () => [...document.querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.textContent!.trim()));
const EXPERIMENTAL = "currently experimental";

/** Steps the stage with one retention setting and reads what the reader sees after each step. */
function walk(kept: "10" | "36") {
  const { trace, stage } = parts();
  const { container } = render(
    <PlayerProvider id="a5" trace={trace}>
      <StepControls playerId="a5" />
      {stage}
    </PlayerProvider>,
  );
  fireEvent.click(screen.getByRole("radio", { name: kept }));
  const read = (name: string) => container.querySelector(`[data-${name}]`)!.textContent!;
  const seen = () => [read("kept"), read("away"), read("place")];
  const steps = [seen()];
  for (let i = 0; i < 4; i++) {
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    steps.push(seen());
  }
  return steps;
}

describe("table formats compared", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("opens on the default of 10 kept commits, before any read, labelled simulated", () => {
    const { trace, stage } = parts();
    render(<PlayerProvider id="a5" trace={trace}>{stage}</PlayerProvider>);
    expect(screen.getByRole("radio", { name: "10" }).getAttribute("aria-checked")).toBe("true");
    expect(document.querySelector("[data-place]")!.textContent).toBe("not read yet");
    expect(body()).toMatch(/simulated/);
  });

  it("loses the billing job's place after one hour with 10 commits kept", () => {
    // 10 commits x 5 minutes = about 50 minutes, shorter than the 60 between reads.
    expect(walk("10").slice(1)).toEqual([
      ["about 50 min", "0 min, 0 commits", "inside the estimate"],
      ["about 50 min", "60 min, 12 commits", "may be cleaned"],
      ["about 50 min", "120 min, 24 commits", "may be cleaned"],
      ["about 50 min", "240 min, 48 commits", "may be cleaned"],
    ]);
  });

  it("keeps the place through one missed run with 36, and not through four hours", () => {
    // 36 x 5 = about 180 minutes: covers 60 and 120, not 240.
    expect(walk("36").slice(1).map(([kept, , place]) => [kept, place])).toEqual([
      ["about 180 min", "inside the estimate"],
      ["about 180 min", "inside the estimate"],
      ["about 180 min", "inside the estimate"],
      ["about 180 min", "may be cleaned"],
    ]);
  });

  it("teaches a latest-value feed and an estimated window, never every change or a certain place", () => {
    const [first, next, , last] = STEPS.map((s) => s.text);
    expect(first).toContain("latest value of each changed ride, not every change");
    expect(next).toContain("latest value of each ride changed since that place");
    expect(next).toContain("past the 10-commit estimate, inside the 36-commit one");
    expect(last).toContain("either estimated window");
    walk("10");
    expect(body()).toContain("Estimates only");
  });

  it("compares the three formats on five questions", () => {
    render(<Compare />);
    expect(rows().map((r) => r[0])).toEqual(["Current table named by", "Row changes by key", "Changed rows for jobs", "Cleanup rule", "Change layout later"]);
    expect(rows()[0].slice(1)).toEqual(["catalog pointer", "numbered log beside the data (a catalog-managed table: its catalog)", "timeline"]);
    // Iceberg does not enforce identifier uniqueness, so the cell must not hand that to the engine by default.
    expect(rows()[1][1]).toBe("MERGE; the writer must keep keys unique");
    expect(rows()[3][1]).toMatch(/5.day/);
    expect(rows()[3][2]).toMatch(/7.day/);
    expect(rows()[3][3]).toContain("10 commits");
    expect(rows()[4][3]).toBe("not compared here");
  });

  it("gives three starting choices, each with where it stops being right", () => {
    render(<Choose />);
    expect(rows().map((r) => r[0])).toEqual(["Hudi, merge-on-read", "Iceberg", "Delta Lake"]);
    for (const row of rows()) expect(row[2].length, row[0]).toBeGreaterThan(20);
    expect(rows()[0][2]).toContain("several independent writers");
  });

  it("computes the sizing and the retention trap from the stated assumptions", () => {
    // 60 x 24 = 1,440; x 30 = 43,200; every 5 minutes 1,440 / 5 = 288; 10 commits at 1 minute = 10 minutes.
    render(<Sizing />);
    expect(body()).toMatch(/Estimated, assuming one commit a minute/);
    for (const words of ["1,440", "43,200", "about 10 minutes", "288"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Trap />);
    for (const words of ["about 50 minutes", "every 60 minutes", "12 commits", "about 120 minutes", "24 commits", "36", "about 180 minutes"]) expect(body(), words).toContain(words);
    expect(body()).toMatch(/Estimated/);
  });

  it("lists four breakages with notice and repair, and five follow-ups", () => {
    render(<Failures />);
    const failures = asked();
    expect(failures.map((f) => f.question)).toEqual([
      "Two drivers write one Delta table on S3",
      "Cleanup removes what a reader needs",
      "The changed-rows reader uses the wrong feature",
      "A table feature an older engine cannot read",
    ]);
    for (const f of failures) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    expect(failures[1].answer).toContain("do not come back");
    expect(failures[2].answer).toContain("current state only");
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
    expect(asked().find((a) => /two jobs/i.test(a.question))!.answer).toContain(EXPERIMENTAL);
  });

  it("names the settings and conditions, and claims nothing wider about Hudi", () => {
    const text = mdx();
    for (const words of [
      "`write.merge.mode`",
      "`delta.enableChangeDataFeed`",
      "`VACUUM`",
      "`history.expire.max-snapshot-age-ms`",
      "`hoodie.clean.commits.retained`",
      "`KEEP_LATEST_COMMITS`",
      "`SINGLE_WRITER`",
      "`LAZY`",
      "`create_changelog_view`",
      "one Spark driver",
      EXPERIMENTAL,
      "latest value per inserted or updated key",
      "returns each change with the record before and after it",
      "copy-on-write tables only",
      "the amount owed and its revision",
      "One transaction",
      "both commit or neither does",
      "`ON CONFLICT DO UPDATE`",
      "an equal or older revision changes nothing",
      "Same revision, different fare",
      "moves only forward",
      "payment provider",
      "its own id",
      "choose **Interactive**, then press **next**",
    ]) expect(text, words).toContain(words);
    expect(text).not.toMatch(/exactly.once|rerun.?safe|no data loss|the best format|CDC query/i);
    expect(text).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|debezium/i);
    expect(text.match(/^## /gm)!.length).toBeLessThanOrEqual(7);
  });

  it("asks five practice questions that stand alone, with the sheet's answers", () => {
    const text = mdx().split('<section data-section="practice">')[1];
    expect(text.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["about 20 minutes", "at least 23", "appended data only", "after it was enabled", "net +10", "Iceberg"]) expect(text, words).toContain(words);
  });

  it("draws what names the table in each format, and a production board with its real writers", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!;
    for (const words of ["Iceberg", "catalog", "Delta Lake", "numbered log", "Hudi", "timeline"]) expect(panel().textContent, words).toContain(words);
    // Three alternatives: one wire down each column, none between them.
    const wires = [...panel().querySelector("svg.sd-board-wide")!.querySelectorAll("path[data-thread]")];
    expect(wires).toHaveLength(3);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(10);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("table")).toEqual(["writer"]);
    expect(into("billing")).toEqual(["table"]);
    expect(into("billdb")).toEqual(["billing"]);
    expect(into("query")).toEqual(["table"]);
    expect(into("report")).toEqual(["query"]);
    // The alert compares billing's saved place with the table's oldest kept one, so it needs both.
    expect(into("monitor")).toEqual(["billdb", "table"]);
  });
});
