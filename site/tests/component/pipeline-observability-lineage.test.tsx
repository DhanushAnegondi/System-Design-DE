// D6 page parts against values worked out by hand from content/claims/d6.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/pipeline-observability-lineage";
import { Choices, Failures, FollowUps, RunRows, Sizes, Sql } from "@/components/stages/pipeline-observability-lineage/data";
import { datasetRows, pages, runRows } from "@/components/stages/pipeline-observability-lineage/rules";
import { arch } from "@/content/arch";
import { pages as registry } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "pipeline-observability-lineage";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf-8");
const mdx = () => read(`src/content/concepts/${SLUG}.mdx`);
const sqlFile = (name: string) => read(`../sql/${SLUG}/${name}.sql`);
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));

describe("Observability and lineage", () => {
  it("is registered as a concept page", () => {
    expect(registry.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // 200 x 24 x 365 x 1.1 = 1,927,200; x 3 = 5,781,600; 12 downstream tables: 12 + 1 = 13 pages, grouped by cause 1 (claims 18, 19).
  it("works out the run rows, the dataset rows and the pages of the estimate", () => {
    expect(runRows(200, 24, 365, 1.1)).toBe(1_927_200);
    expect(datasetRows(1_927_200, 3)).toBe(5_781_600);
    expect(pages(12, false)).toBe(13);
    expect(pages(12, true)).toBe(1);
    render(<Sizes />);
    for (const words of ["Estimat", "1,927,200", "5,781,600", "13 pages", "1 page"]) expect(body(), words).toContain(words);
    expect(mdx()).toContain("the first limit you meet is the person reading the pages");
  });

  // The sheet's stage: attempt 1 is recorded, fails, one alert opens and is sent, 07:00 asks the downstream query, a second
  // alerter pass sends nothing, attempt 2 succeeds, the alert closes.
  it("walks the failed night: one run row, one alert, three datasets, one page", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="d6" trace={trace}>
        <StepControls playerId="d6" />
        {stage}
      </PlayerProvider>,
    );
    const text = (what: string) => container.querySelector(`[data-${what}]`)!.textContent;
    const runs = () => [...container.querySelectorAll("[data-runs] li")].map((li) => li.textContent);
    const row = () => [...runs(), text("alert"), text("downstream"), text("pages")];
    const failed = "attempt 1: failed at 02:10, column fare_cents not found";
    const open = "open since 02:11, sent 02:11";
    const three = "revenue_daily, revenue_dashboard, station_usage";
    const expected = [
      ["attempt 1: none yet", "attempt 2: none yet", "none", "not asked yet", "0"],
      ["attempt 1: running, heartbeat 02:00", "attempt 2: none yet", "none", "not asked yet", "0"],
      [failed, "attempt 2: none yet", "none", "not asked yet", "0"],
      [failed, "attempt 2: none yet", open, "not asked yet", "1, this pass 1"],
      [failed, "attempt 2: none yet", open, three, "1"],
      [failed, "attempt 2: none yet", open, three, "1, this pass 0"],
      [failed, "attempt 2: success at 07:20, 1,000 rows", open, three, "1"],
      [failed, "attempt 2: success at 07:20, 1,000 rows", "closed at 07:21", three, "1, this pass 0"],
    ];
    // SA-5: the box a step changes takes the accent border. Worked by hand from `expected`: step 1 writes attempt 1; 2 fails it;
    // 3 opens the alert and sends one page; 4 lists the datasets; 5 is a pass that sends 0; 6 writes attempt 2; 7 closes the alert.
    const lit = () => ["runs", "alert", "downstream", "pages"].filter((k) => container.querySelector(`[data-${k}]`)!.parentElement!.className.includes("border-accent"));
    const marked = [[], ["runs"], ["runs"], ["alert", "pages"], ["downstream"], ["pages"], ["runs"], ["alert", "pages"]];
    expect(row()).toEqual(expected[0]);
    expect(lit()).toEqual(marked[0]);
    expect(screen.getByRole("group", { name: "Step controls" })).toBeTruthy();
    let at = 0;
    for (const want of expected.slice(1)) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(row()).toEqual(want);
      expect(lit(), `step ${++at}`).toEqual(marked[at]);
    }
    expect(trace.steps).toHaveLength(7);
    // MI-3: a caption is at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
    // PE-1: the fourth step is the peak and says what it proves; PE-3: the last step shows the settled state.
    expect(trace.steps[3].caption).toContain("One failed job, three datasets affected, one alert");
    expect(trace.steps[6].caption).toContain("alert closes");
  });

  it("shows the run rows, the four sources, six failures and five follow-ups", () => {
    for (const [Table, rows, words] of [
      [RunRows, 2, ["run-101", "run-102", "failed", "success", "1,000", "column fare_cents not found", "empty"]],
      [Choices, 4, ["Orchestrator history only", "Your own run tables", "run_results.json", "Lineage service", "only executed nodes", "filter-only"]],
    ] as const) {
      render(<Table />);
      expect(document.querySelectorAll("tbody tr"), String(words[0])).toHaveLength(rows);
      for (const w of words) expect(body(), w).toContain(w);
      cleanup();
    }
    render(<Failures />);
    expect(asked()).toHaveLength(6);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    for (const words of ["heartbeat stopped", "no run row", "outside alarm", "notified_at", "floor, not a ceiling", "recent window"]) expect(body(), words).toContain(words);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
    for (const words of ["one alert job owns open and close and runs one pass at a time", "Snowflake standard tables", "Every error", "the graph is complete"]) expect(body(), words).toContain(words);
  });

  it("prints each SQL file as written, without its comments", () => {
    for (const name of ["schema", "finish", "silent", "downstream", "open_alert", "close_alert"] as const) {
      render(<Sql of={name} />);
      const shown = document.querySelector("[data-code-card]")!.textContent!;
      const lines = sqlFile(name).split("\n").filter((l) => l.trim() && !l.startsWith("--"));
      expect(lines.length, name).toBeGreaterThan(0);
      for (const line of lines) expect(shown, `${name}: ${line}`).toContain(line.trim());
      expect(shown, name).not.toContain("--");
      expect(mdx(), name).toContain(`<Sql of="${name}" />`);
      cleanup();
    }
  });

  it("keeps the sheet's conditions, settings and numbers on the page", () => {
    const text = mdx();
    for (const words of [
      "one row per attempt, written before the work starts",
      "before any work",
      "`status = 'running'`",
      "more than 10 minutes",
      "last heard exactly 10 minutes ago is not listed",
      "unknown lineage",
      "A silent run is not a failed run",
      "`all_done`",
      "work that never reached a worker",
      "`run_results.json`",
      "did not report",
      "`WITH RECURSIVE`",
      "`UNION`",
      "perform cycle detection",
      "ended and listed each dataset once",
      "a floor, not a ceiling",
      "reads every run ever recorded",
      "my_model+",
      "Enterprise or Enterprise+",
      "`OBJECT_DEPENDENCIES`",
      "filter or join",
      "deleted tables",
      "`ON CONFLICT",
      "keeps its `opened_at` and `notified_at`",
      "reopened",
      "at least once",
      "Only one alert job runs the open and close statements, one pass at a time",
      "would write the same alerts",
      "an alert of kind `silent`",
      "The first job's run for 28 November failed at 02:10 the next morning",
      "do not enforce a primary key",
      "would remove that need",
      "`INSUFFICIENT_DATA`",
      "treating missing data as breaching",
      "composite alarm",
      "whether it died",
    ]) expect(text, words).toContain(words);
    // Claim 7 names three datasets, not four.
    expect(text).toMatch(/three datasets: `revenue_daily`, `revenue_dashboard` and `station_usage`/);
    // Two "per feed" alert jobs would both write every alert: the page says one job runs the statements.
    expect(text).not.toContain("per feed");
    expect(text).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|\bits docs\b|\bthe docs say\b/i);
    expect(text.match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...text.matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(text.match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // W1: the first sentence names no tool.
    expect(openings[0]).not.toMatch(/dbt|Iceberg|PostgreSQL|Snowflake|Spark|DuckDB|Airflow/);
    // A raw backtick would break a Reveal question string.
    for (const q of text.matchAll(/<Reveal question="([^"]*)"/g)) expect(q[1], q[1]).not.toContain("`");
  });

  it("gives four self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(4);
    for (const words of ["20 minutes", "Attempt 2 is running", "25 minutes", "The silent list shows attempt 2", "stays open", "b, c and d", "d once", "thought dead", "attempt 1's row", "No alert opens", "the publish step", "crashed after sending", "sends again", "carry the key"]) {
      expect(practice, words).toContain(words);
    }
  });

  it("links to neighbouring pages that exist", () => {
    for (const slug of ["quality-dimension-checks", "pipeline-tests-write-audit-publish", "data-contracts"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(registry.map((p) => p.slug), slug).toContain(slug);
    }
  });

  it("draws the idea board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["One row", "Three queries", "One alert"]) expect(panel(), words).toContain(words);
    const labels = screen.getAllByRole("tab").map((t) => t.textContent);
    // The production board is the last tab.
    expect(labels.at(-1)).toMatch(/In production/);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    expect(nodes.length).toBeLessThanOrEqual(10);
    // Writers: the scheduler starts the workers; each worker writes its run rows and its data; the alert job reads the run
    // rows, alone writes the alerts, sends to the chat and writes its heartbeat metric; the alarm reads that metric.
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      ["scheduler>workers", "workers>runs", "workers>warehouse", "runs>alerter", "alerter>alerts", "alerter>chat", "alerter>alarm", "alarm>chat"].sort(),
    );
    expect(edges.filter((e) => e.to === "alerts").map((e) => e.from)).toEqual(["alerter"]);
    expect(edges.filter((e) => e.to === "runs").map((e) => e.from)).toEqual(["workers"]);
  });

  it.each([false, true])("crosses no wire with another, narrow=%s", (narrow) => {
    const lines = placeTiers(arch[SLUG], narrow).edges.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
    expect(lines.length).toBeGreaterThan(0);
    // An upright run and a level run cross when each passes strictly inside the other's span.
    const between = (v: number, a: number, b: number) => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1;
    const crossed = lines.flatMap((a) =>
      lines.flatMap((b) =>
        a !== b && a.runs.some(([p, q]) => Math.abs(p[0] - q[0]) < 0.01 && b.runs.some(([r, s]) => Math.abs(r[1] - s[1]) < 0.01 && between(p[0], r[0], s[0]) && between(r[1], p[1], q[1])))
          ? [`${a.name} x ${b.name}`]
          : [],
      ),
    );
    expect(crossed).toEqual([]);
  });
});
