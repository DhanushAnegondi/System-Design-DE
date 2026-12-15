// F5 page parts against values worked out by hand from content/claims/f5.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/batch-elt-warehouse";
import { Choices, Failures, FollowUps, Sizes, Steps } from "@/components/stages/batch-elt-warehouse/data";
import {
  at,
  batchId,
  clock,
  copyOutcome,
  credits,
  elapsed,
  megabytes,
  mbPerFile,
  nightlyCredits,
  publishGuard,
  readable,
  rerunCheck,
  skippedStarts,
  statementsFor,
  statusKnown,
  newestPerRide,
  type Entry,
} from "@/components/stages/batch-elt-warehouse/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "batch-elt-warehouse";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const cells = () => [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));

describe("Batch ELT in a warehouse", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("knows which load status COPY can tell, and what our check does about it (claim 3, practice 2)", () => {
    // Known while the file, its own load or the table's first load is within 64 days.
    expect(statusKnown(10, 10, 100)).toBe(true);
    expect(statusKnown(64, 200, 200)).toBe(true);
    expect(statusKnown(80, 65, 64)).toBe(true);
    // Practice 2: a rerun 70 days on, with every date older than 64 days, cannot be told.
    expect(statusKnown(70, 70, 70)).toBe(false);
    expect(copyOutcome(true, false)).toBe("not reloaded");
    expect(copyOutcome(false, false)).toBe("skipped");
    expect(copyOutcome(false, true)).toBe("loaded again");
    // Our check reads batch_log: past the window a batch it already holds is refused, a new one is loaded; inside the
    // window a failed batch is rerun (row 1 and row 4 of "What breaks").
    const log: Entry[] = [{ batch: 128, state: "published" }, { batch: 129, state: "failed" }];
    expect(rerunCheck(129, log, false)).toBe("refuse");
    expect(rerunCheck(130, log, false)).toBe("load");
    expect(rerunCheck(129, log, true)).toBe("load");
  });

  it("reads only loaded, built or published batches up to this one, and keeps each ride once (protocol)", () => {
    const log: Entry[] = [
      { batch: 126, state: "published" },
      { batch: 127, state: "replaced" },
      { batch: 128, state: "failed" },
      { batch: 129, state: "loaded" },
      { batch: 130, state: "loaded" },
    ];
    // Batch 130 is after this build; 127 was replaced and 128 failed, so their rows stay in raw unread.
    expect(readable(log, 129)).toEqual([126, 129]);
    expect(readable(log, 130)).toEqual([126, 129, 130]);
    expect(readable([], 129)).toEqual([]);
    // A correction of ride r2 arrives in batch 129; staging keeps the row from the highest readable batch.
    const raw = [
      { ride: "r1", batch: 126, fare: 300 },
      { ride: "r2", batch: 126, fare: 250 },
      { ride: "r2", batch: 129, fare: 275 },
      { ride: "r3", batch: 128, fare: 900 },
      { ride: "r4", batch: 130, fare: 100 },
    ];
    expect(newestPerRide(raw, readable(log, 129)).map((r) => `${r.ride}:${r.batch}:${r.fare}`)).toEqual(["r1:126:300", "r2:129:275"]);
  });

  it("swaps only while the build schema holds the batch, and never compares the two schemas (crash points)", () => {
    // Normal: live b-0128, build b-0129, batch_log built b-0129.
    expect(publishGuard({ built: 129, live: 128, build: 129 })).toBe("swap");
    // Crash (c): the swap committed, batch_log was not updated. Live already holds the batch; the build schema holds b-0128.
    expect(publishGuard({ built: 129, live: 129, build: 128 })).toBe("mark published");
    // A repeated publish after that does nothing more: the guard still marks and never swaps back.
    expect(publishGuard({ built: 129, live: 129, build: 128 })).not.toBe("swap");
    // A failed test left the build schema on the previous batch: no swap.
    expect(publishGuard({ built: 129, live: 128, build: 128 })).toBe("stop");
    expect(batchId(129)).toBe("b-0129");
  });

  it("works out the sizing, the bill and the freshness of claims 15 and 16 by hand", () => {
    // 200,000 x 400 = 80,000,000 bytes = 80 MB; 80 / 24 = 3.33 MB.
    expect(megabytes(200_000, 400)).toBe(80);
    expect(mbPerFile(200_000, 400, 24)).toBeCloseTo(3.333, 3);
    // 100x: 20,000,000 x 400 = 8,000 MB; 8,000 / 24 = 333.3 MB.
    expect(megabytes(20_000_000, 400)).toBe(8_000);
    expect(mbPerFile(20_000_000, 400, 24)).toBeCloseTo(333.33, 2);
    // 1,440 names need 2 statements of at most 1,000; 24 need one.
    expect(statementsFor(1_440)).toBe(2);
    expect(statementsFor(24)).toBe(1);
    expect(statementsFor(1_000)).toBe(1);
    // Work only: 1 x 2/60 + 4 x 20/60 = 0.033 + 1.333.
    expect(credits(1, 2)).toBeCloseTo(0.0333, 4);
    expect(credits(4, 20)).toBeCloseTo(1.3333, 4);
    expect(credits(1, 2) + credits(4, 20)).toBeCloseTo(1.3667, 4);
    // With 60 s of auto-suspend: 0.05 + 1.40 = 1.45 a night, 43.5 a month. At 600 s: 0.2 + 2.0 = 2.2, 66.
    expect(credits(1, 2, 60)).toBeCloseTo(0.05, 5);
    expect(credits(4, 20, 60)).toBeCloseTo(1.4, 5);
    expect(nightlyCredits(60)).toBeCloseTo(1.45, 5);
    expect(nightlyCredits(60) * 30).toBeCloseTo(43.5, 5);
    expect(credits(1, 2, 600)).toBeCloseTo(0.2, 5);
    expect(credits(4, 20, 600)).toBeCloseTo(2.0, 5);
    expect(nightlyCredits(600)).toBeCloseTo(2.2, 5);
    expect(nightlyCredits(600) * 30).toBeCloseTo(66, 5);
    // A ride finished at 23:59 is visible at 01:24, 85 minutes on.
    expect(elapsed(at(23, 59), at(1, 24))).toBe(85);
    expect(clock(at(1, 24))).toBe("01:24");
    // A 60-minute build publishes at 02:04 and skips the hourly start at 02:00.
    expect(skippedStarts(at(1, 0), 60, at(2, 4))).toEqual([at(2, 0)]);
    // Practice 4: a start every 20 minutes from 01:00 with the run ending 01:24 skips 01:20 only.
    expect(skippedStarts(at(1, 0), 20, at(1, 24)).map(clock)).toEqual(["01:20"]);
    expect(skippedStarts(at(1, 0), 20, at(1, 22)).map(clock)).toEqual(["01:20"]);
    expect(skippedStarts(at(1, 0), 60, at(1, 24))).toEqual([]);
  });

  it("walks b-0129 with a reader at each moment, in both nights, and accents only what changed", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="f5" trace={trace}>
        <StepControls playerId="f5" />
        {stage}
      </PlayerProvider>,
    );
    const keys = ["files", "raw", "build", "swap", "place"];
    const read = () => keys.map((k) => container.querySelector(`[data-value=${k}]`)!.textContent!);
    const accented = () => [...container.querySelectorAll("[data-box]")].filter((e) => e.className.includes("border-accent")).map((e) => e.getAttribute("data-box"));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    // Frame 0: the last published batch, b-0128, for every reader.
    expect(read()[1]).toContain("batch_log: b-0128 published");
    expect(read()[3]).toBe("A dashboard query returns as of batch b-0128");
    expect(read()[4]).toBe("A dashboard query returns as of batch b-0128");
    expect(accented()).toEqual([]);
    next();
    expect(read()[0]).toBe("24 hourly files, then the manifest at 01:00, which lists 200,000 rides");
    expect(accented()).toEqual(["files"]);
    next();
    expect(read()[1]).toBe("200,000 rows from the 24 named files, as the manifest says. batch_log: b-0129 loaded");
    expect(accented()).toEqual(["raw"]);
    next();
    // Build: the clone is half rebuilt and the live schema is untouched; built in place, the reader sees two batches at once.
    expect(read()[2]).toContain("fct_rides holds b-0129, daily_revenue still b-0128");
    expect(read()[3]).toBe("A dashboard query returns as of batch b-0128");
    expect(read()[4]).toContain("fct_rides is b-0129 beside daily_revenue of b-0128");
    expect(accented()).toEqual(["build", "place"]);
    next();
    expect(read()[1]).toContain("batch_log: b-0129 built");
    expect(read()[2]).toBe("All tests pass, so batch_info, built last, holds b-0129");
    expect(accented()).toEqual(["raw", "build", "place"]);
    next();
    expect(read()[3]).toBe("At 01:24 one swap made the new schema live. A dashboard query returns as of batch b-0129");
    expect(read()[1]).toContain("batch_log: b-0129 published");
    expect(read()[2]).toContain("Holds b-0128 again after the swap");
    expect(accented()).toEqual(["raw", "build", "swap", "place"]);
    expect(trace.steps).toHaveLength(5);
    expect(trace.steps.map((s) => s.phase)).toEqual(["land", "land", "build", "build", "publish"]);
    expect(body()).toMatch(/simulated/);

    // The failing night: the test of daily_revenue fails at 01:19.
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "A revenue test fails" })));
    // Same step, other night: the swap box has not moved and the in-place reader sees the failed table.
    expect(read()[1]).toContain("batch_log: b-0129 failed");
    expect(read()[2]).toBe("The daily_revenue test fails at 01:19, so batch_info is skipped and still holds b-0128");
    expect(read()[3]).toBe("No swap runs: a dashboard query still returns as of batch b-0128");
    expect(read()[4]).toBe("No step holds the failed daily_revenue back: it stays visible");
    // Step back to the test step: the clone-and-swap reader still sees b-0128; the in-place reader sees the failed table.
    fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(read()[3]).toBe("A dashboard query returns as of batch b-0128");
    expect(read()[4]).toBe("The new fct_rides and the new daily_revenue that failed its test are both visible");
    expect(accented()).toEqual(["raw", "build", "place"]);

    // The peak step says what it proves; a caption is one sentence of at most 90 characters, so it fits 3 lines on a phone (MI-3).
    expect(trace.steps[3].caption).toBe("Tests run as models build, and a failure skips batch_info, which is built last.");
    for (const step of trace.steps) {
      expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
      expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(step.caption)], step.caption).toHaveLength(1);
    }
  });

  it("keeps every box value within 100 characters, so a box stays 3 lines on a phone", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="f5" trace={trace}>
        <StepControls playerId="f5" />
        {stage}
      </PlayerProvider>,
    );
    const longest = () => Math.max(...[...container.querySelectorAll("[data-value]")].map((v) => v.textContent!.length));
    expect(longest()).toBeLessThanOrEqual(100);
    for (const night of ["A revenue test fails", "Tests pass"]) {
      act(() => void fireEvent.click(screen.getByRole("radio", { name: night })));
      for (let i = 0; i < 5; i++) {
        fireEvent.click(screen.getByRole("button", { name: "next" }));
        expect(longest(), night).toBeLessThanOrEqual(100);
      }
      for (let i = 0; i < 5; i++) fireEvent.click(screen.getByRole("button", { name: "back" }));
    }
  });

  it("shows who runs each step, the sizing, six failures, the choices and four follow-ups", () => {
    render(<Steps />);
    expect(cells().map((c) => c[0])).toEqual(["Land", "Load", "Build and test", "Publish", "Read"]);
    expect(cells().every((c) => c.length === 4)).toBe(true);
    expect(cells()[3][2]).toContain("the only write to the live schema");
    cleanup();
    render(<Choices />);
    expect(cells().map((c) => c[0])).toEqual(["Load", "Build and publish", "Run"]);
    expect(cells().every((c) => c.length === 3)).toBe(true);
    cleanup();
    render(<Sizes />);
    expect(cells()).toEqual([
      ["Files a day", "200,000 rides x 400 bytes = 80 MB a day, 80 / 24 = 3.3 MB a file, far under the 100 to 250 MB guide"],
      ["At 100 times", "20,000,000 rides x 400 bytes = 8,000 MB a day, 8,000 / 24 = 333 MB a file, at the guide's size or larger"],
      ["FILES list", "24 names, so one statement. One file a minute is 1,440 names, so 2 statements"],
      ["Credits a night", "Work: 1 x 2/60 + 4 x 20/60 = 0.033 + 1.333 = 1.367. With 60 seconds of auto-suspend: 1 x 3/60 + 4 x 21/60 = 0.05 + 1.40 = 1.45, so 43.5 a month. At the default 600 seconds: 1 x 12/60 + 4 x 30/60 = 0.2 + 2.0 = 2.2, so 66 a month"],
      ["Freshness", "Manifest 01:00, publish 01:24: a ride finished at 23:59 is visible after 85 minutes. A build 3 times as long publishes at 02:04 and skips the next start of an hourly schedule"],
    ]);
    expect(body()).toContain("Estimated, assuming");
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(6);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    expect(asked()[1].answer).toContain("Never FORCE");
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
    // W15 and TX-1: no filler, no markdown marks and no provenance wording in what is built.
    expect(body()).not.toMatch(/`|\*\*|\bquiet(ly)?\b|\breal\b|the docs|its docs/i);
  });

  it("draws the board of the parts, one writer for each table and the readers starting at the live schema", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Raw tables", "Build schema", "Live schema"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(12);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from);
    // The load task is the only writer of raw; the publish task the only writer of the live schema; readers write nothing.
    expect(into("raw")).toEqual(["load"]);
    expect(into("live")).toEqual(["publish"]);
    expect(edges.filter((e) => e.from === "dash" || e.from === "finance")).toEqual([]);
    expect(edges.map((e) => `${e.from}>${e.to}:${e.label ?? ""}`).sort()).toEqual(
      ["app>api:calls", "api>pg:writes", "pg>export:reads", "export>files:writes", "files>load:reads", "load>raw:writes", "raw>build:reads", "build>publish:gates", "publish>live:swaps", "live>dash:", "live>finance:"].sort(),
    );
  });

  it.each([false, true])("crosses no wire and merges no two arrowheads, narrow=%s", (narrow) => {
    const placed = placeTiers(arch[SLUG], narrow).edges;
    const lines = placed.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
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
    // Two arrows into one node keep their own heads.
    const heads = placed.map(({ points }) => points.at(-1)!);
    const shared = heads.flatMap((a, i) => heads.flatMap((b, j) => (j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 8 ? [`${lines[i].name} | ${lines[j].name}`] : [])));
    expect(shared).toEqual([]);
  });
});

describe("the page text", () => {
  const segments = (text: string) => [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(text)];

  it("keeps the sheet's conditions, settings and protocol on the page", () => {
    render(<><Steps /><Choices /><Sizes /><Failures /><FollowUps /></>);
    const text = mdx() + body();
    for (const words of [
      "the only writer of raw",
      "the only writer of the live schema, and its only write is the swap",
      "Nobody edits the live schema by hand",
      "at most 1000 names",
      "ON_ERROR = ABORT_STATEMENT",
      "a missing file stops the load instead of leaving a short batch",
      "compares the rows loaded with the manifest's count",
      "waits for a manifest of its own",
      "never read, and staging keeps one row per `ride_id`",
      "within 64 days",
      "When all three are older, COPY cannot tell and skips the file by default",
      "may duplicate data",
      "new checksum",
      "nobody uses `FORCE`",
      "one row for each file and row number",
      "typically within a minute",
      "roughly 100 to 250 MB",
      "A failing test on an upstream resource blocks the resources downstream",
      "does not stop the build",
      "more threads raise the load",
      "zero failing rows passes",
      "the volume test compares the rows in raw",
      "the sum of `fare_cents` in raw for that batch",
      "MERGE by default",
      "a 3-day window",
      "an older correction needs a rebuild",
      "several source rows match one target row",
      "on_schema_change",
      "CREATE OR REPLACE is atomic",
      "next to the old `daily_revenue`",
      "a single rename operation",
      "what the build did not rewrite still equals the live data",
      "unchanged data is shared with the source",
      "built by dbt last, inside the build schema",
      "skips it",
      "never compares the two schemas",
      "schema-changing statement (DDL)",
      "repeats the tests, the grant check and the swap",
      "From dbt 1.13",
      "IGNORE GRANTS",
      "never a view",
      "the page reloads on a mismatch",
      "closed figure",
      "reopens the day",
      "sets the batch to `failed`",
      "swaps back only while the live `batch_info` still shows that batch",
      "no build starts while that holds",
      "transient by default",
      "no Fail-safe",
      "7 more days",
      "one instance of a task graph runs at a time",
      "a failed load never reaches the build",
      "Our publish task does not rely on the task's state",
      "shares no compute with other warehouses",
      "60-second minimum",
      "catchup is off by default",
      "Estimated, assuming",
      "1.45",
      "At 3.3 MB a file",
      "refreshing",
      "partial refresh",
      "skip all three",
    ]) expect(text.toLowerCase(), words).toContain(words.toLowerCase());
    // Closed input sits before the build, and the guard text before its crash points.
    expect(mdx().indexOf("never read, and staging")).toBeLessThan(mdx().indexOf("dbt turns raw"));
    expect(mdx().indexOf("A repeated publish does nothing")).toBeLessThan(mdx().indexOf("Show what a crash at each point leaves"));
    // The page runs nothing: no command or code block, no filler, path or provenance wording.
    expect(mdx()).not.toMatch(/```|<CodeCard|SELECT .+ FROM |scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|the docs|its docs|docs say|\bsimulat/i);
    // FORCE is only ever the weak answer, never advice.
    expect(text).not.toMatch(/Strong: [^.]*FORCE|use `?FORCE`? to/);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect(segments(opening), opening).toHaveLength(1);
    // W1: the first sentence names no tool. PA-2: no countdown words.
    expect(openings[0]).not.toMatch(/Snowflake|dbt|S3|PostgreSQL|COPY/);
    expect(text).not.toMatch(/time (left|remaining)/i);
    // An attribute is not parsed as markdown, so a backtick there would be shown as typed.
    expect(mdx()).not.toMatch(/(question|label)="[^"]*`/);
    // A stray carriage return or a garbled word would show on the page.
    expect(mdx()).not.toMatch(/\u0000|\bides\b/);
  });

  it("lets a rerun set a load- or build-failed batch back to loaded, never a rolled-back one", () => {
    // The build sets failed (stage night 2) and the closed-input rule never reads a failed batch, so the repair
    // of "What breaks" row 4 must name the task that moves the state back, or a rerun builds without the night.
    render(<Failures />);
    const repair = asked().find((f) => f.question.startsWith("A test fails after upstream"))!.answer;
    expect(repair).toContain("sets the batch back to loaded");
    expect(repair).toContain("never does for a batch the publish task failed in a rollback");
    expect(mdx()).toContain("never one the publish task failed in a rollback");
  });

  it("writes no sentence of six words or more twice", () => {
    render(<><Steps /><Choices /><Sizes /><Failures /><FollowUps /></>);
    const prose = (mdx() + " " + body()).replace(/<[^>]+>/g, " ").replace(/[`*]/g, "");
    const sentences = prose.split(/(?<=[.!?])\s+/).map((s) => s.replace(/\s+/g, " ").trim().toLowerCase()).filter((s) => s.split(" ").length >= 6);
    const seen = new Set<string>();
    const again = sentences.filter((s) => (seen.has(s) ? true : (seen.add(s), false)));
    // The stage and board draw their own words; the page text alone must not repeat a sentence.
    expect(sentences.length).toBeGreaterThan(100);
    expect(again).toEqual([]);
  });

  it("gives five self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of [
      "15 minutes",
      "file 17 is missing from S3 at 01:00",
      "the same load reruns",
      "70 days after the batch first loaded",
      "the table's first load is older than 64 days too",
      "Our check finds the batch in `batch_log` and refuses",
      "becomes `replaced`",
      "raw holds the manifest's 200,000 rows",
      "which `b-0129` carries in full",
      "`batch_info` is skipped and the swap never runs",
      "the publish ends at 01:24",
      "4 x 20/60 = 1.33 credits",
      "4 x 21/60 = 1.40 credits",
      "the next start at 01:40 finds the batch published",
      "at 01:25 the finance total is wrong",
      "the rollback is gone",
    ]) expect(practice, words).toContain(words);
    expect(practice).not.toMatch(/in the walk|as shown|above|simulation|the stage/i);
  });

  it("links to neighbouring pages instead of repeating them", () => {
    const linked = ["ingestion-patterns", "full-and-incremental-loads", "cdc-wal-debezium", "transformation-layers", "models-per-layer", "orchestration-at-platform-scale", "pipeline-tests-write-audit-publish", "cdc-to-lakehouse", "materialized-datasets", "versioned-view-swap", "medallion-lakehouse"];
    expect(linked.length).toBeGreaterThan(10);
    for (const slug of linked) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
    // The troubleshooting page is built beside this one; the link is checked as text until its entry lands.
    expect(mdx()).toContain("](/questions/warehouse-bill-doubled/)");
  });
});
