// @vitest-environment node
// Q-06. Expected values are read by hand from data/orders/captured/traces/question-loads.json and question-naive.json.
import { describe, expect, it, vi } from "vitest";
import { loadViews } from "@/components/page/concept-data";
import { commitSteps, inspectContent } from "@/components/proto/architecture/inspect";
import type { ArchitectureData } from "@/diagrams/architecture/types";
import architecture from "@/generated/architecture/idempotent-hourly-orders-load.json";
import { loadTraces } from "@/lib/trace/load";
import { scan } from "@/player/reduce";

vi.mock("server-only", () => ({}));

const data = architecture as unknown as ArchitectureData;
const traces = loadTraces();
const trace = (id: string) => traces.find((t) => t.id === id)!;
const concept = commitSteps(trace("concept-commit-overwrite"));
// Once per trace: loadViews hashes every file, and scan replays every row change.
const views = Object.fromEntries(["question-loads", "question-naive"].map((id) => [id, loadViews(trace(id))]));
const states = Object.fromEntries(["question-loads", "question-naive"].map((id) => [id, scan(trace(id))]));

function card(targetId: string, stepId: string | null, traceId = "question-loads") {
  const t = trace(traceId);
  const index = stepId === null ? -1 : t.steps.findIndex((s) => s.id === stepId);
  const state = index < 0 ? t.initial : states[traceId][index].state;
  const target = [...data.nodes, ...data.edges].find((x) => x.id === targetId)!;
  return inspectContent(data, target, { trace: t, index, state, concept }, views[traceId]);
}
const parts = (c: ReturnType<typeof card>) => [c.body].flat();
const entries = (c: ReturnType<typeof card>) => parts(c).flatMap((p) => (p.kind === "kv" ? p.entries : []));
const tables = (c: ReturnType<typeof card>) => parts(c).flatMap((p) => (p.kind === "table" ? [p] : []));

describe("architecture card content", () => {
  it("source database: the table name and no count, which the traces do not hold", () => {
    const c = card("postgres", "extract-load-0002");
    expect(c.title).toBe("Postgres");
    expect(entries(c)).toEqual([["table", "public.orders"]]);
    expect(c.cite).toBe("postgres--timestamptz-stored-utc");
    expect(c.chip).toBeUndefined();
  });

  it("job: the committed extract SQL only on a step that runs it", () => {
    const [sql] = parts(card("extract", "extract-load-0002"));
    expect(sql.kind).toBe("sql");
    expect(sql.kind === "sql" && sql.details).toBe("Show SQL");
    // The three window lines of sql/source/010_extract_window.sql, copied by hand, common indent removed.
    expect(sql.kind === "sql" && sql.code).toBe(
      [
        "where",
        "    updated_at >= current_setting('sdde.window_from')::timestamptz",
        "    and updated_at < current_setting('sdde.window_to')::timestamptz",
      ].join("\n"),
    );
    expect(parts(card("extract", "load-0002"))).toEqual([]);
    expect(parts(card("merge", "load-0002"))).toEqual([]);
  });

  it("staging: file name, rows and bytes of the latest extract", () => {
    expect(entries(card("staging", "load-0002"))).toEqual([
      ["file", "load_0002.csv"],
      ["rows", "7"],
      ["bytes", "770"],
    ]);
    expect(parts(card("staging", "create"))).toEqual([]);
    expect(parts(card("staging", "backfill-commit"))).toEqual([]);
  });

  it("table format: rows beside distinct orders, nothing else, and the concept link", () => {
    const c = card("iceberg", "load-0003-run1-commit");
    expect(parts(c)).toEqual([{ kind: "kv", inline: true, entries: [["rows", "160"], ["orders", "160"]] }]);
    expect(c.link).toEqual({ label: "see inside at this commit", href: "/concepts/iceberg-one-commit#cp=8" });
  });

  it("table format: nothing invented before the first commit; the naive load shows rows stored twice, no link", () => {
    const empty = card("iceberg", null);
    expect(entries(empty)).toEqual([["rows", "0"], ["orders", "0"]]);
    expect(empty.link).toBeUndefined();
    // 155 + 7 + 9 + 9 + 149 appended rows, 160 different order ids.
    const naive = card("iceberg", "backfill", "question-naive");
    expect(entries(naive)).toEqual([["rows", "329"], ["orders", "160"]]);
    expect(naive.link).toBeUndefined();
  });

  it("docs node and docs edge: no provenance chip and no digit anywhere", () => {
    for (const id of ["scheduler", "scheduler-to-extract"]) {
      const c = card(id, "load-0003-run1-commit");
      expect(JSON.stringify(c)).not.toMatch(/from docs|captured/);
      expect(JSON.stringify(c)).not.toMatch(/\d/);
    }
  });

  it("the evidence mark alone withholds numbers, whatever the component", () => {
    const t = trace("question-loads");
    const index = t.steps.findIndex((s) => s.id === "extract-load-0002");
    const at = { trace: t, index, state: states["question-loads"][index].state, concept };
    for (const id of ["staging", "iceberg", "extract-to-staging"]) {
      const target = [...data.nodes, ...data.edges].find((x) => x.id === id)!;
      const c = inspectContent(data, { ...target, evidence: "docs" }, at, views["question-loads"]);
      expect(entries(c).filter(([key]) => key !== "from" && key !== "to")).toEqual([]);
      expect(tables(c)).toEqual([]);
      expect(c.link).toBeUndefined();
    }
  });

  it("edge: from, to, what moves, and rows only when this step captured them", () => {
    const c = card("extract-to-staging", "extract-load-0002");
    expect(c.title).toBe("Extract to CSV staging file");
    expect(entries(c)).toEqual([
      ["from", "Extract"],
      ["to", "CSV staging file"],
      ["rows moved", "7"],
    ]);
    expect(c.trailer).toBe("The exported rows, in CSV format.");
    expect(entries(card("extract-to-staging", "load-0002"))).toHaveLength(2);
    expect(entries(card("merge-to-iceberg", "load-0002"))).toContainEqual(["rows changed", "7"]);
    expect(entries(card("merge-to-iceberg", "load-0003-run2"))).toContainEqual(["rows changed", "0"]);
    expect(entries(card("merge-to-iceberg", "read"))).toHaveLength(2);
    expect(entries(card("staging-to-merge", "load-0002"))).toHaveLength(2);
  });

  it("every node and edge stays inside the card limits at every step of both traces", () => {
    for (const traceId of ["question-loads", "question-naive"]) {
      for (const step of trace(traceId).steps) {
        for (const { id, cards } of [...data.nodes, ...data.edges]) {
          const c = card(id, step.id, traceId);
          expect(entries(c).length).toBeLessThanOrEqual(4);
          for (const t of tables(c)) expect(t.rows.length).toBeLessThanOrEqual(3);
          expect(c.cite).toBe(cards[0]);
        }
      }
    }
  });
});
