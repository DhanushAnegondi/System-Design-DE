// H4 page parts: what the reader sees, against values typed by hand from content/claims/h4.md
// ("What the run showed") and the capture.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/sql-execution-performance";
import {
  Correlated, CorrelatedSql, ForcedLoop, ForcedPlan, JoinSql, LoadEndSql, MemorySql, PlanAfter, PlanBefore, Prepared,
  PreparedSql, ReportSql, Rollback, RollbackSql, Scans, Spill,
} from "@/components/stages/sql-execution-performance/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "sql-execution-performance";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const prose = () => page().replace(/`/g, "").replace(/\s+/g, " ");
const squash = (sql: string) => sql.replace(/\s+/g, " ").trim();

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

function openStage() {
  const { trace, stage } = parts();
  const { container } = render(
    <PlayerProvider id="h4" trace={trace}>
      <StepControls playerId="h4" />
      {stage}
    </PlayerProvider>,
  );
  const nodes = () =>
    [...container.querySelectorAll("[data-node]")].map((n) =>
      [n.getAttribute("data-node"), n.querySelector("[data-est]")!.textContent, n.querySelector("[data-actual]")!.textContent].join(" | "),
    );
  const marked = (what: "reached" | "current") => [...container.querySelectorAll(`[data-node][data-${what}]`)].map((n) => n.getAttribute("data-node"));
  return {
    container,
    nodes,
    marked,
    next: () => fireEvent.click(screen.getByRole("button", { name: "next" })),
    pick: (name: string) => fireEvent.click(screen.getByRole("radio", { name })),
    picked: () => screen.getByRole("radio", { checked: true }).textContent,
  };
}

const BEFORE = ["sort | 1 | 5,000", "join | 1 | 5,000", "rides | 1 | 5,000", "payments | 1 | 5,000"];
const AFTER = ["sort | 1,000 | 5,000", "join | 1,000 | 5,000", "rides | 5,000 | 5,000", "hash | 5,000 | 5,000", "payments | 5,000 | 5,000"];

describe("sql execution and performance", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("walks the plan from the bottom scan up, then shows the settled plan after ANALYZE", () => {
    const stage = openStage();
    expect(stage.picked()).toBe("Before ANALYZE");
    expect(stage.nodes()).toEqual(BEFORE);
    const reached = [["rides"], ["rides", "payments"], ["join", "rides", "payments"], ["sort", "join", "rides", "payments"]];
    const current = [["rides"], ["payments"], ["join"], ["sort"]];
    reached.forEach((want, i) => {
      stage.next();
      expect(stage.marked("reached"), `step ${i + 1}`).toEqual(want);
      expect(stage.marked("current"), `step ${i + 1}`).toEqual(current[i]);
      expect(stage.nodes(), `step ${i + 1}`).toEqual(BEFORE);
    });
    stage.next();
    expect(stage.picked()).toBe("After ANALYZE");
    expect(stage.nodes()).toEqual(AFTER);
    expect(stage.marked("current")).toEqual(["join"]);
  });

  // The step sentence names its plan, so the picker must not swap the plan under it.
  it("keeps each step on its own plan", () => {
    const stage = openStage();
    stage.next();
    stage.pick("After ANALYZE");
    expect(stage.picked()).toBe("Before ANALYZE");
    expect(stage.nodes()).toEqual(BEFORE);
    for (let i = 0; i < 4; i++) stage.next();
    stage.pick("Before ANALYZE");
    expect(stage.picked()).toBe("After ANALYZE");
    expect(stage.nodes()).toEqual(AFTER);
  });

  it("compares both plans before the walk starts, with join type and loops", () => {
    const stage = openStage();
    expect(stage.container.textContent).toContain("Nested Loop");
    expect(stage.container.textContent).toContain("5,000 loops");
    expect(stage.container.textContent).toContain("24,995,000 pairs removed");
    stage.pick("After ANALYZE");
    expect(stage.nodes()).toEqual(AFTER);
    expect(stage.container.textContent).toContain("Hash Join");
    expect(stage.container.textContent).not.toContain("Nested Loop");
    expect(stage.container.textContent).not.toContain("loops");
    // The join is still wrong after ANALYZE and says so.
    expect(stage.container.querySelector('[data-node="join"]')!.textContent).toContain("5 times the estimate");
    expect(stage.container.querySelector('[data-node="rides"]')!.textContent).toContain("as estimated");
  });

  it("never says ANALYZE made every estimate right", () => {
    const { trace } = parts();
    expect(trace.steps).toHaveLength(5);
    expect(trace.steps[0].caption).toContain("first step where the two part");
    expect(trace.steps[4].caption).toContain("1,000");
    expect(trace.steps[4].caption).toContain("not exact");
    expect(page()).toContain("moved toward");
    expect(prose()).not.toMatch(/every estimate (is |was )?(right|correct|exact)|estimates? (are|were) now (right|correct|exact)/i);
  });

  // W16: every statement a reader can copy is one the run sent.
  it("shows only statements the run sent", () => {
    const file = read("../../../sql/h4/cases.sql");
    const steps = new Map(file.split("-- step: ").slice(1).map((block) => {
      const [name, ...body] = block.split("\n");
      return [name.trim(), squash(body.filter((l) => !l.startsWith("--")).join("\n"))];
    }));
    const explain = steps.get("explain")!;
    const sent = new Set([...steps.values()].flatMap((sql) => [sql, `${explain} ${sql}`]));
    sent.add(`${explain} EXECUTE by_station (1)`);
    sent.add(`${explain} EXECUTE by_station (7)`);
    const { container } = render(
      <><ReportSql /><LoadEndSql /><JoinSql /><ForcedLoop /><CorrelatedSql /><PreparedSql /><MemorySql /><RollbackSql /></>,
    );
    const cards = [...container.querySelectorAll("pre")].map((pre) => [...pre.querySelectorAll("code > span")].map((l) => l.textContent).join("\n"));
    expect(cards).toHaveLength(8);
    const statements = cards.flatMap((card) => card.split(";").map(squash).filter(Boolean));
    expect(statements.length).toBeGreaterThan(12);
    expect(statements.filter((s) => !sent.has(s))).toEqual([]);
    expect(page()).not.toContain("```");
  });

  it("prints the captured plans as they came", () => {
    const capture = JSON.parse(read("../../../data/h4/captured/capture.json"));
    const { container } = render(<><PlanBefore /><PlanAfter /><ForcedPlan /></>);
    const shown = [...container.querySelectorAll("pre")].map((pre) => [...pre.querySelectorAll("code > span")].map((l) => l.textContent).join("\n"));
    expect(shown).toEqual([capture.k3.plan_text, capture.k4.plan_text, capture.k2.forced.plan_text].map((t: string) => t.trimEnd()));
    expect(shown[2]).toContain("loops=204");
  });

  it("labels the nested loop with 204 loops as forced", () => {
    expect(prose()).toMatch(/forced[^.]*nested loop|nested loop[^.]*forced/i);
    expect(prose()).toContain("loops=204");
  });

  it("tabulates scans, the correlated columns and the prepared plan as captured", () => {
    render(<><Scans /><Correlated /><Prepared /></>);
    // The hub did not get a sequential scan.
    expect(rows("Two stations, one index")).toEqual([
      ["1, the hub", "10,000", "50%", "Bitmap Heap Scan"],
      ["7", "204", "1.02%", "Bitmap Heap Scan"],
    ]);
    // The dependency statistics helped the real pair and made the impossible one worse.
    expect(rows("Estimated rows, station 7 filtered by city")).toEqual([
      ["c7", "10", "204", "204"],
      ["c1", "110", "204", "0"],
    ]);
    expect(rows("Estimated and actual rides for one prepared statement")).toEqual([
      ["generic", "400", "400"],
      ["custom", "10,000", "204"],
      ["actual", "10,000", "204"],
    ]);
  });

  it("tabulates the spill and the rollback as captured", () => {
    render(<><Spill /><Rollback /></>);
    expect(rows("Small and large work_mem")).toEqual([
      ["Sort all rides", "external merge, 544kB on disk", "quicksort, 1,745kB in memory"],
      ["Hash join rides, payments", "16 batches", "1 batch"],
    ]);
    expect(rows("Total of all fares, with and without ROLLBACK")).toEqual([
      ["rides, rolled back", "174,875.00", "174,875.00"],
      ["a copy, not rolled back", "174,875.00", "199,875.00"],
    ]);
  });

  // 50 + 0.1 x 20,000,000 = 2,000,050; / 100,000 a day = 20.0005, so day 21. 100 x 3 x 64 = 19,200.
  // Practice: 50 + 0.1 x 5,000,000 = 500,050; day 5 ends at 500,000, so day 6. The load: 50 + 0.1 x 20,000 = 2,050.
  it("states the arithmetic with its assumptions", () => {
    const text = prose();
    for (const part of ["50 + 0.1 x 20,000,000 = 2,000,050", "day 21", "100 x 3 x 64 = 19,200", "50 + 0.1 x 5,000,000 = 500,050", "day 6", "50 + 0.1 x 20,000 = 2,050"]) {
      expect(text).toContain(part);
    }
    expect(text).toContain("Estimated, assuming");
  });

  it("makes no claim of speed or timing, no filler and no provenance", () => {
    expect(page()).not.toMatch(/\bms\b|millisecond|\d+ seconds?\b/i);
    expect(page()).not.toMatch(/\bfaster\b|speed(s|ed)? up|\bquick(er|ly)\b/i);
    expect(page()).not.toMatch(/\b(real|quiet|quietly|exactly once|idempotent)\b/i);
    expect(page()).not.toMatch(/in (our|the) (run|capture)|not captured|our design, not/i);
    expect(page()).not.toContain("How this was made");
  });

  // Batch 21 fact review, items 7-12: each statement is no wider than its card or the capture.
  it("states the conditions behind its advice", () => {
    const text = prose();
    expect(text).not.toContain("sorts both sides");
    expect(text).toContain("adds a Sort step");
    expect(text).toContain("prepared statement with parameters");
    expect(text).toContain("auto mode");
    expect(text).not.toContain("**Force a custom plan** when");
    expect(text).toContain("If there is a gap");
    expect(text).toContain("not one from a shared pool");
    expect(text).toContain("migration");
    expect(text).toContain("deletes zero rows");
    expect(text).toContain("disposable test copy");
    expect(text).toContain("totals only");
    expect(text).toContain("auto_explain module");
    expect(text).toContain("size limit");
    expect(text).toContain("found in cache");
    expect(text).toContain("16.10");
  });

  it("changes settings only in a session that is then closed", () => {
    const { container } = render(<><ForcedLoop /><PreparedSql /><MemorySql /></>);
    expect(container.textContent).not.toContain("RESET");
    expect(container.textContent).toContain("then close it");
  });

  it("links the neighbouring lessons instead of repeating them", () => {
    for (const slug of ["physical-layout-for-models", "spark-joins-and-aqe", "skew-and-late-data-detection", "materialized-datasets"]) {
      expect(page(), slug).toContain(`/concepts/${slug}/`);
    }
    expect(prose()).toContain("one PostgreSQL 16 server");
  });

  it("opens on a plan board and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["A plan is a tree", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer and reader of the sheet's board table", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(into("rideapi")).toEqual(["rider"]);
    expect(into("appdb")).toEqual(["rideapi"]);
    // The load job copies the day, so it also reads the app database.
    expect(into("loadjob")).toEqual(["appdb"]);
    expect(into("reportdb")).toEqual(["loadjob"]);
    expect(into("reportapi")).toEqual(["cache", "ops", "reportdb"]);
    expect(into("cache")).toEqual(["reportapi"]);
    expect(into("logs")).toEqual(["reportdb"]);
    expect(into("alert")).toEqual(["logs"]);
    expect(topic.nodes.filter((n) => n.icon === "postgres").map((n) => n.id)).toEqual(["appdb", "reportdb"]);
  });
});
