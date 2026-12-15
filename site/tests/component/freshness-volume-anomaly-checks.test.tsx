// D5 page parts against values worked out by hand from content/claims/d5.md and the DuckDB run it describes.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/freshness-volume-anomaly-checks";
import { ArrivalDays, Baselines, EdgeCases, Failures, FollowUps, Lasting, Methods, Naive, Newest, Sizes, Sql, Tables, VolumeDays } from "@/components/stages/freshness-volume-anomaly-checks/data";
import { falseAlarmsADay, runRowsAYear } from "@/components/stages/freshness-volume-anomaly-checks/rules";
import { edge, week } from "@/components/stages/freshness-volume-anomaly-checks/scenes";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "freshness-volume-anomaly-checks";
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
const rowCount = () => document.querySelectorAll("tbody tr").length;

// The seed of the sheet, worked out here by hand: 1,000 on weekdays and 400 at weekends, nudged by one offset a week.
const OFFSETS = [-20, 10, 0, 20, -10, 0, 10, -20];
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

describe("Freshness and volume", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // Sheet claims 1-9 and the stage table: Monday ok, Tuesday short, Wednesday missing, Thursday late, Friday short, Saturday ok.
  it("holds the day verdicts the sheet derived by hand", () => {
    expect(week.engine).toBe("DuckDB v2.0.1");
    expect(week.as_of).toBe("2026-11-29T04:00:00");
    expect(week.days.map((d) => [d.arrival, d.volume, d.rides, d.usual])).toEqual([
      ["on_time", "ok", 1000, 1000],
      ["on_time", "short", 610, 1000],
      ["missing", null, null, 1000],
      ["late", "ok", 1000, 1000],
      ["on_time", "short", 0, 1000],
      ["on_time", "ok", 400, 400],
    ]);
    // Claim 1: a query over the run table alone has no row for Wednesday the 25th.
    expect(week.naive_run_query.rows.map((r) => r.data_day)).toEqual(["2026-11-23", "2026-11-24", "2026-11-26", "2026-11-27", "2026-11-28"]);
    // Claim 7: a floor of 500 passes Tuesday's 610 and flags the normal Saturday of 400 (and Friday's 0).
    expect(week.fixed_floor.rows.map((r) => [r.rides, r.flagged])).toEqual([[1000, false], [610, false], [1000, false], [0, true], [400, true]]);
    // Claim 8: (380 + 380 + 1000 + 610 + 1000 + 0) / 6 = 561.67 and 0.8 of it is 449.33.
    const saturdays = OFFSETS.map((o) => 400 + o);
    const mean = (saturdays[7] + saturdays[7] + 1000 + 610 + 1000 + 0) / 6;
    expect([week.trailing_mean.rows[0].mean, week.trailing_mean.rows[0].limit_rides, week.trailing_mean.rows[0].days]).toEqual([Math.round(mean * 100) / 100, Math.round(0.8 * mean * 100) / 100, 6]);
    // Claim 9: eight earlier Saturdays, an even count, so the two middle values are averaged.
    expect(median(saturdays)).toBe(400);
    // Claims 6 and 11: 0.8 x 1000 = 800 and 10 + 1440 = 1450 minutes.
    expect(0.8 * 1000).toBe(800);
    expect(10 + 1440).toBe(edge.cases.stale_file.judged.minutes_behind);
    expect(week.days.map((d) => d.minutes_behind)).toEqual([10, 10, null, 10, null, 10]);
  });

  it("holds the edge cases of the protocol", () => {
    const c = edge.cases;
    expect([c.before_due.judged.arrival, c.before_due.judged.volume]).toEqual(["waiting", null]);
    expect([c.no_expectation.arrival_rows, c.no_expectation.error]).toEqual([0, "NotExpected"]);
    expect([c.running_only.judged.arrival, c.running_only.judged.rides]).toEqual(["missing", null]);
    expect([c.new_feed.judged.days, c.new_feed.judged.volume]).toEqual([3, "no_baseline"]);
    expect([c.stale_file.judged.minutes_behind, c.stale_file.judged.newest, c.stale_file.normal_day.minutes_behind]).toEqual([1450, "stale", 10]);
    // Claim 12: arg_max keeps the older attempt's newest event, arg_max_null gives the empty value.
    expect([c.zero_row_retry.judged.minutes_behind, c.zero_row_retry.plain_arg_max_minutes]).toEqual([null, 10]);
    expect([c.correction.before.volume, c.correction.after.volume, c.correction.after.arrival]).toEqual(["short", "ok", "on_time"]);
    expect([c.older_finishes_last.both.rides, c.older_finishes_last.both.volume]).toEqual([c.older_finishes_last.only_attempt_2.rides, "ok"]);
    expect([c.missing_then_late.at_04_00.arrival, c.missing_then_late.at_07_00.arrival]).toEqual(["missing", "late"]);
    expect(c.success_without_count).toEqual({ error: "ConstraintException", rows_added: 0 });
    expect([c.double_load.judged.rides, c.double_load.judged.volume]).toEqual([2000, "high"]);
  });

  // Claim 17, by hand: the previous eight Tuesdays of each judged one, as the printed query sees them.
  it("lets the median learn a fault that lasts, as the sheet worked out", () => {
    const history = OFFSETS.map((o) => 1000 + o); // 29 Sep to 17 Nov
    const low = [700, 700, 700, 700, 700]; // 24 Nov, 1, 8, 15 and 22 Dec
    const usual = low.map((_, i) => median([...history, ...low.slice(0, i)].slice(-8)));
    expect(usual).toEqual([1000, 1000, 995, 985, 840]);
    expect(usual.map((u) => 0.8 * u)).toEqual([800, 800, 796, 788, 672]);
    expect(edge.cases.lasting_drop.tuesdays.map((t) => [t.usual, t.limit, t.volume])).toEqual([[1000, 800, "short"], [1000, 800, "short"], [995, 796, "short"], [985, 788, "short"], [840, 672, "ok"]]);
  });

  it("works out the run rows and the alarms for claims 18 and 19", () => {
    expect([runRowsAYear(500, 1), runRowsAYear(500, 24)]).toEqual([182_500, 4_380_000]);
    expect([falseAlarmsADay(500, 1), falseAlarmsADay(500, 24)]).toEqual([5, 120]);
    render(<Sizes />);
    for (const words of ["Estimate", "500 feeds", "1 check in 100", "182,500", "4,380,000", "120"]) expect(body(), words).toContain(words);
  });

  // The sheet's stage table, step by step: what is expected, each day's arrival and volume, the run rows of the day in focus.
  it("walks the week one day at a time", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="d5" trace={trace}>
        <StepControls playerId="d5" />
        {stage}
      </PlayerProvider>,
    );
    const judged = () =>
      [...container.querySelectorAll("[data-row]")]
        .filter((e) => e.getAttribute("data-arrival"))
        .map((e) => `${e.getAttribute("data-row")!.slice(8)}:${e.getAttribute("data-arrival")}:${e.getAttribute("data-volume")}:${e.getAttribute("data-rides")}`)
        .join(" ");
    const expected = (n: number) => container.querySelectorAll("[data-due]").length === n;
    const runs = () => [...document.querySelectorAll("[data-run]")].map((e) => e.getAttribute("data-run"));
    const week_ = ["23:on_time:ok:1000", "24:on_time:short:610", "25:missing:empty:", "26:late:ok:1000", "27:on_time:short:0", "28:on_time:ok:400"];
    expect(judged()).toBe("");
    expect(expected(0)).toBe(true);
    expect(screen.getByRole("group", { name: "Step controls" })).toBeTruthy();
    for (let step = 1; step <= 7; step++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(expected(6), `step ${step}`).toBe(true);
      expect(judged(), `step ${step}`).toBe(week_.slice(0, Math.max(0, step - 1)).join(" "));
    }
    expect(trace.steps).toHaveLength(7);
    // The settled step is Saturday with every verdict still shown.
    expect(runs()).toHaveLength(1);
    // The peak: Wednesday, absent from the run table.
    cleanup();
    const peak = render(
      <PlayerProvider id="d5b" trace={trace}>
        <StepControls playerId="d5b" />
        {stage}
      </PlayerProvider>,
    );
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(peak.container.querySelectorAll("[data-run]")).toHaveLength(0);
    expect(peak.container.querySelector("[data-runs]")!.textContent).toContain("no run row for 25 Nov");
    expect(trace.steps[3].title).toBe("Wednesday: missing");
    // Monday, two rows: the failed attempt 1 and the successful attempt 2.
    cleanup();
    render(
      <PlayerProvider id="d5c" trace={trace}>
        <StepControls playerId="d5c" />
        {stage}
      </PlayerProvider>,
    );
    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(runs()).toEqual(["1|failed|24 Nov 02:10|-", "2|success|24 Nov 02:40|1,000"]);
    // MI-3: a caption is at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
  });

  it("prints the SQL files the run executed, without their comments", () => {
    for (const name of ["schema", "arrival", "volume", "newest_event", "naive_run_query", "fixed_floor", "trailing_mean"] as const) {
      render(<Sql of={name} />);
      const shown = document.querySelector("[data-code-card]")!.textContent!;
      const file = sqlFile(name);
      expect(file, name).toMatch(/^-- |^CREATE/);
      for (const line of file.split("\n").filter((l) => l.trim() && !l.startsWith("--"))) expect(shown, line).toContain(line.trim());
      expect(shown, name).not.toContain("--");
      cleanup();
    }
    render(<Sql of="arrival" />);
    expect(body()).toContain("LEFT JOIN load_runs");
    cleanup();
    render(<Sql of="newest_event" />);
    expect(body()).toContain("arg_max_null");
  });

  it("shows the tables of the page, each with at most five rows", () => {
    for (const [Table, rows, words] of [
      [ArrivalDays, 4, ["missing", "late", "none", "05:40"]],
      [VolumeDays, 5, ["610", "800", "empty", "320"]],
      [Baselines, 3, ["500", "449.33", "320", "flagged"]],
      [Newest, 2, ["1,450", "10", "stale"]],
      [Methods, 4, ["Fixed floor", "Same-weekday median", "Managed detector"]],
      [Lasting, 5, ["840", "672", "985"]],
      [EdgeCases, 5, ["waiting", "an error that the day was not expected", "running"]],
    ] as const) {
      render(<Table />);
      expect(rowCount(), Table.name).toBe(rows);
      for (const w of words) expect(body(), w).toContain(w);
      cleanup();
    }
    render(<Tables />);
    expect(body()).toContain("PRIMARY KEY (feed, data_day, attempt)");
    cleanup();
    // The run table alone returns five days and nothing for Wednesday the 25th.
    render(<Naive />);
    expect(body()).toContain("It returns 5 days: 23 Nov, 24 Nov, 26 Nov, 27 Nov, 28 Nov.");
    expect(body()).toContain("nothing for 25 Nov");
  });

  it("shows six failures and five follow-ups", () => {
    render(<Failures />);
    expect(asked()).toHaveLength(6);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    for (const words of ["checker runs after the load", "No expectation row", "Replayed old file", "0 rows", "Holiday", "Drop that lasts"]) expect(body(), words).toContain(words);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("keeps the sheet's conditions, settings and numbers on the page", () => {
    const text = mdx();
    for (const words of [
      "a load that never ran leaves no row, so start from what you expected",
      "DuckDB 2.0.1",
      "never reads the clock",
      "`LEFT JOIN`",
      "run with 0 rides is a measured 0",
      "never a pass",
      "`waiting`",
      "`missing`",
      "`late`",
      "`no_baseline`",
      "`stale`",
      "never improves",
      "highest successful attempt",
      "an older attempt that finishes after a newer one changes nothing",
      "we do not rejudge it when only the usual changes",
      "judges again every day with a new run row",
      "These limits are ours",
      "averages the two middle values",
      "`arg_max_null`",
      "`loaded_at_field`",
      "`filter`",
      "`warn_after`",
      "does not check freshness",
      "Enterprise Edition",
      "at least two weeks",
      "average runtime",
      "no deadline",
      "limit `latest`",
      "people's attention",
      "UTC",
    ]) expect(text, words).toContain(words);
    expect(text).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|\bits docs\b|the docs say/i);
    expect(text.match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...text.matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(text.match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // No raw backticks inside a Reveal question string.
    for (const [, question] of text.matchAll(/<Reveal question="([^"]*)"/g)) expect(question).not.toContain("`");
  });

  it("states only numbers the run produced", () => {
    const text = mdx();
    const [mon, tue, wed, thu, fri, sat] = week.days;
    expect([tue.rides, tue.usual, 0.8 * tue.usual!]).toEqual([610, 1000, 800]);
    const said = [
      "Tuesday loads 610 rides",
      "Wednesday's load never runs",
      "05:40",
      `Friday's succeeds with no rides`,
      `${edge.cases.stale_file.judged.minutes_behind.toLocaleString("en-US")} minutes`,
      "(10 + 1,440)",
      `${week.trailing_mean.rows[0].mean} a day`,
      `0.8 of it, ${week.trailing_mean.rows[0].limit_rides}`,
      "(700 + 980) / 2 = 840, a limit of 672",
      "at 120 alarms a day",
      "the 9 data days",
      // The eight Saturdays of the seed, by hand: 400 plus the weekly offsets -20, 10, 0, 20, -10, 0, 10, -20.
      "380, 410, 400, 420, 390, 400, 410 and 380",
      // The Airflow fact is worded as Airflow's, with the hedge that this reading is ours.
      "In Airflow, callbacks run only when a state changes through execution by a worker, so by our reading",
      "That holds once every run that finished by `$as_of` has its row stored",
    ];
    for (const sentence of said) expect(text, sentence).toContain(sentence);
    expect([mon.arrival, thu.arrival, wed.arrival, fri.volume, sat.volume]).toEqual(["on_time", "late", "missing", "short", "ok"]);
  });

  it("gives four self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(4);
    for (const words of ["20 minutes", "03:00", "03:20", "`waiting`", "`missing`", "`late`", "90, 100, 100, 110, 110, 120, 120 and 500", "88", "156.25", "125", "two weeks ago", "`no_baseline`", "610", "09:00", "Tuesdays judged after 09:00", "is told"]) {
      expect(practice, words).toContain(words);
    }
    // Practice 4 is Tuesday's correction, not Monday's, whose attempt 2 is already in the week.
    expect(practice).not.toContain("Monday's corrected");
  });

  it("links to neighbouring pages that exist", () => {
    for (const slug of ["quality-dimension-checks", "pipeline-tests-write-audit-publish", "event-time-watermarks", "pipeline-observability-lineage"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
  });

  it("draws the idea board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Expect", "Count", "Verdict"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    expect(nodes.length).toBeLessThanOrEqual(10);
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      // The scheduler starts the load; the load reads the export and writes rides and its run row; the expectation job writes
      // the due times ahead; the checker reads both and writes verdicts; the alert reads them.
      ["checker>results", "expect>warehouse", "files>loader", "loader>warehouse", "results>alert", "scheduler>loader", "warehouse>checker"].sort(),
    );
    // The board is last of the tabs.
    expect(screen.getAllByRole("tab").at(-1)!.textContent).toContain("In production");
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
