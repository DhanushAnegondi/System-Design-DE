// D1 page parts against values worked out by hand from content/claims/d1.md and the DuckDB run it describes.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/quality-dimension-checks";
import { BlockOrWarn, DbtTests, Failures, FollowUps, Missing, Sizes, Sql, Tables, Validity } from "@/components/stages/quality-dimension-checks/data";
import { rowsRead } from "@/components/stages/quality-dimension-checks/rules";
import { checks, edge } from "@/components/stages/quality-dimension-checks/scenes";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "quality-dimension-checks";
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

describe("Quality dimensions", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // Hand-derived in the sheet: 3 missing, 3 repeats, 6 invalid (NOT sees 2), 5 unknown stations (join 295), 130 minutes.
  it("holds the counts the sheet derived by hand", () => {
    const q = checks.queries;
    expect([q.completeness.failing, q.uniqueness.failing, q.validity.failing, q.validity.naive_not, q.consistency.failing, q.consistency.inner_join_rows, q.freshness.age_minutes]).toEqual([3, 3, 6, 2, 5, 295, 130]);
    expect(checks.batch).toEqual({ listed: 300, stored: 300, distinct_ids: 297, count_fare_cents: 296 });
    expect(edge.cases.empty_batch.raw).toEqual({ completeness: 300, uniqueness: 0, validity: 0, consistency: 0, age_minutes: null });
    expect(edge.cases.empty_batch.aggregates).toEqual({ count_star: 0, max_ended_at: null, sum_fare_cents: null });
    expect(edge.cases.revision_2_then_1.revision_2_age_minutes).toBe(3010);
    expect(checks.engine).toBe("DuckDB v2.0.1");
  });

  it("works out the rows read for claims 20 to 22", () => {
    expect([rowsRead(5), rowsRead(2), rowsRead(1), rowsRead(365)]).toEqual([10_000_000, 4_000_000, 2_000_000, 730_000_000]);
    render(<Sizes />);
    for (const words of ["Estimate", "2,000,000 rides", "10,000,000", "4,000,000", "730,000,000"]) expect(body(), words).toContain(words);
  });

  // The sheet's stage table, step by step: the manifest and stored counts, each check's count and verdict, the day.
  it("walks one batch through five checks and then an empty batch", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="d1" trace={trace}>
        <StepControls playerId="d1" />
        {stage}
      </PlayerProvider>,
    );
    const text = (what: string) => container.querySelector(`[data-${what}]`)!.textContent;
    const rows = () =>
      [...container.querySelectorAll("[data-check]")]
        .filter((e) => e.getAttribute("data-count"))
        .map((e) => `${e.getAttribute("data-check")}:${e.getAttribute("data-count")}:${e.getAttribute("data-verdict")}`)
        .join(" ");
    const row = () => [text("listed"), text("stored"), rows(), text("day")];
    const done = "completeness:3:fail";
    const expected = [
      ["nothing yet", "nothing yet", "", "not judged"],
      ["300 rides", "300 rows", "", "not judged"],
      ["300 rides", "300 rows", done, "not judged"],
      ["300 rides", "300 rows", `${done} uniqueness:3:fail`, "not judged"],
      ["300 rides", "300 rows", `${done} uniqueness:3:fail validity:6:fail`, "not judged"],
      ["300 rides", "300 rows", `${done} uniqueness:3:fail validity:6:fail consistency:5:fail`, "not judged"],
      ["300 rides", "300 rows", `${done} uniqueness:3:fail validity:6:fail consistency:5:fail freshness:130 min:pass`, "not judged"],
      ["300 rides", "300 rows", `${done} uniqueness:3:fail validity:6:fail consistency:5:fail freshness:130 min:pass`, "not publishable"],
      ["300 rides", "0 rows", "completeness:300: uniqueness:0: validity:0: consistency:0: freshness:no rides:", "not judged"],
      ["300 rides", "0 rows", "completeness:300:fail uniqueness:0:not_evaluated validity:0:not_evaluated consistency:0:not_evaluated freshness:no rides:not_evaluated", "not publishable"],
    ];
    expect(row()).toEqual(expected[0]);
    expect(screen.getByRole("group", { name: "Step controls" })).toBeTruthy();
    for (const want of expected.slice(1)) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(row()).toEqual(want);
    }
    expect(trace.steps).toHaveLength(9);
    // The settled step: a count of 0 is shown beside a verdict that is not a pass.
    expect(container.querySelector('[data-check="uniqueness"]')!.getAttribute("data-verdict")).toBe("not_evaluated");
    // MI-3: a caption is at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
  });

  it("prints the SQL files the run executed, without their comments", () => {
    for (const name of ["completeness", "uniqueness", "validity", "consistency", "freshness"] as const) {
      render(<Sql of={name} />);
      const shown = document.querySelector("[data-code-card]")!.textContent!;
      const file = sqlFile(name);
      expect(file, name).toMatch(/^-- /);
      for (const line of file.split("\n").filter((l) => l.trim() && !l.startsWith("--"))) expect(shown, line).toContain(line.trim());
      expect(shown, name).not.toContain("--");
      cleanup();
    }
    render(<Sql of="validity" />);
    expect(body()).toContain("IS NOT TRUE");
    cleanup();
    render(<Sql of="consistency" />);
    expect(body()).toContain("NOT EXISTS");
  });

  it("shows the tables, the two rules and the missing-input cases", () => {
    render(<Tables />);
    expect(body()).toContain("PRIMARY KEY (day, revision)");
    cleanup();
    render(<Validity />);
    expect(document.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(body()).toContain("NOT (fare_cents >= 0)");
    cleanup();
    render(<Missing />);
    expect(document.querySelectorAll("li")).toHaveLength(3);
    for (const words of ["all five waiting, counts left empty; day: provisional", "completeness fail with 300; the other four not_evaluated; day: not publishable", "completeness pass with 0; the other four not_evaluated; day: needs confirmation"]) {
      expect(body(), words).toContain(words);
    }
  });

  it("shows the decision tables, six failures and five follow-ups", () => {
    for (const [Table, rows, words] of [
      [BlockOrWarn, 5, ["Block", "180 minute limit is ours"]],
      [DbtTests, 4, ["unique", "not_null", "accepted_values", "relationships"]],
    ] as const) {
      render(<Table />);
      expect(document.querySelectorAll("tbody tr")).toHaveLength(rows);
      for (const w of words) expect(body(), w).toContain(w);
      cleanup();
    }
    render(<BlockOrWarn />);
    expect(body()).toContain("180 minute limit is ours");
    // the day rule blocks on a freshness fail (quality.py day_verdict), so the row must not say Warn
    expect(body()).toContain("Block. Our day rule needs all five checks to pass");
    expect(body()).not.toContain("Warn");
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(6);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    for (const words of ["IS NOT TRUE", "Never delete one copy", "last published day", "set the error threshold on purpose"]) expect(body(), words).toContain(words);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("keeps the sheet's conditions, settings and numbers on the page", () => {
    const text = mdx();
    for (const words of [
      "a check that saw nothing has not passed",
      "our grouping, not a standard",
      "DuckDB 2.0.1",
      "Checks run only when the batch's manifest and its load record both exist",
      "a batch's rows are never changed",
      "`IS NOT TRUE`",
      "`count(fare_cents)` is 296",
      "apart from `list`, `first` and `last`",
      "`max` and `sum` return `NULL`",
      "`waiting`",
      "`not_evaluated`",
      "the day is publishable only after a person confirms it",
      "`warn_after` and `error_after`",
      "must not be read as fresh",
      "`error_if` first",
      "`!=0`",
      "`store_failures`",
      "not enforced",
      "`NOT NULL`",
      "none of the four can say that a ride which should exist is absent",
      "We run one checker per batch",
      "marked superseded",
      "3,010 minutes",
      "No engine speed is claimed",
    ]) expect(text, words).toContain(words);
    expect(text).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b/i);
    expect(text.match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...text.matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(text.match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
  });

  it("states only numbers the run produced", () => {
    const text = mdx();
    const q = checks.queries;
    const said = [
      `Yet ${q.completeness.failing} listed rides are missing and ${q.uniqueness.failing} rides are stored twice`,
      `It returns ${q.completeness.failing}: \`${checks.missing_ids[0]}\`, \`${checks.missing_ids[1]}\` and \`${checks.missing_ids[2]}\``,
      `The manifest lists ${checks.batch.listed} rides and ${checks.batch.stored} rows are stored`,
      `The ${checks.batch.stored} rows hold ${checks.batch.distinct_ids} different ids`,
      `\`count(*)\` is ${checks.batch.stored} and \`count(fare_cents)\` is ${checks.batch.count_fare_cents}`,
      `The ${q.validity.failing} are 2 negative fares and 4 empty ones`,
      `It returns ${q.consistency.failing}`,
      `would return ${q.consistency.inner_join_rows} rows`,
      `${q.freshness.age_minutes} minutes. Our limit is ${checks.limit_minutes} minutes`,
      `Its freshness age is ${edge.cases.revision_2_then_1.revision_2_age_minutes.toLocaleString("en-US")} minutes`,
      `rides \`R201\` to \`R205\` name \`S99\``,
    ];
    for (const sentence of said) expect(text, sentence).toContain(sentence);
    // The two kinds of bad fare are counted from the planted rows.
    const planted = checks.planted_rows;
    expect([planted.filter((r) => r.fare_cents === null).length, planted.filter((r) => r.fare_cents !== null && r.fare_cents < 0).length]).toEqual([4, 2]);
    expect(planted.filter((r) => r.station_id === "S99").map((r) => r.ride_id)).toEqual(["R201", "R202", "R203", "R204", "R205"]);
  });

  it("gives five self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["20 minutes", "200 rides", "198 different ids", "2 listed rides", "NULL, -1", "1 and 2", "500 rides", "Completeness fails with 500", "`waiting`", "superseded", "is told"]) {
      expect(practice, words).toContain(words);
    }
  });

  it("links to neighbouring pages that exist", () => {
    for (const slug of ["source-target-reconciliation"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
  });

  it("draws the idea board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Batch", "Five checks", "Verdict"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    expect(nodes.length).toBeLessThanOrEqual(10);
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      // The app writes the files; the loader reads them and writes the warehouse; the checker reads it and writes the results; the alert reads both.
      ["app>files", "files>loader", "loader>warehouse", "warehouse>checker", "checker>results", "results>dash", "results>alert", "warehouse>alert"].sort(),
    );
  });

  it.each([false, true])("crosses no wire with another, narrow=%s", (narrow) => {
    const lines = placeTiers(arch[SLUG], narrow).edges.map(({ edge: e, points }) => ({ name: `${e.from}>${e.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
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
