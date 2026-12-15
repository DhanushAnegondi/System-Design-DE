// E1 page parts against values worked out by hand from content/claims/e1.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/data-platform-layers";
import { Choices, Failures, FollowUps, GuardCases, Layers, Sizes } from "@/components/stages/data-platform-layers/data";
import { decide, minutes, onScreen, rounds, type Day } from "@/components/stages/data-platform-layers/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "data-platform-layers";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const cells = () => [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));
const v1: Day = { version: 1, rides: 1180, final: false };
const v2: Day = { version: 2, rides: 1212, final: true };

describe("Platform layers", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("decides each case of the day's guard", () => {
    // No input list: nothing is published, whatever is stored.
    expect(decide([], null)).toBe("no-list");
    expect(decide([v1], null)).toBe("no-list");
    // No row or a lower stored version: publish. A higher stored version: stale, write nothing.
    expect(decide([], v1)).toBe("publish");
    expect(decide([v1], v2)).toBe("publish");
    expect(decide([v2], v1)).toBe("stale");
    // The same version: nothing to do only when the rides and the mark both match.
    expect(decide([v2], v2)).toBe("same");
    expect(decide([v2], { ...v2, rides: 1000 })).toBe("conflict");
    expect(decide([v2], { ...v2, final: false })).toBe("conflict");
    // Two rows for one day is a wrong table, even when one row matches.
    expect(decide([v2, v2], v2)).toBe("conflict");
    // A complete list that names no files publishes 0, final.
    expect(decide([], { version: 1, rides: 0, final: true })).toBe("publish");
  });

  it("shows a day with no row as not loaded, never as 0", () => {
    expect(onScreen(null)).toBe("not loaded");
    expect(onScreen({ version: 1, rides: 0, final: true })).toBe("0 rides, final");
    expect(onScreen(v1)).toBe("1,180 rides, provisional");
    expect(onScreen(v2)).toBe("1,212 rides, final");
  });

  it("works out the rounds and minutes of 500 loads at both limits", () => {
    // Claim 16: ceil(500 / 16) = 32 rounds of 6 minutes; ceil(500 / 32) = 16 rounds.
    expect([rounds(500, 16), minutes(500, 16, 6)]).toEqual([32, 192]);
    expect([rounds(500, 32), minutes(500, 32, 6)]).toEqual([16, 96]);
    // A part round still takes a whole round: 33 loads on 16 slots take 3.
    expect(rounds(33, 16)).toBe(3);
  });

  it("walks one ride day from the empty morning to the stale rerun", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="cp" trace={trace}>
        <StepControls playerId="cp" />
        {stage}
      </PlayerProvider>,
    );
    const read = () => ["storage", "task", "compute", "table", "dash"].map((k) => container.querySelector(`[data-value="${k}"]`)!.textContent);
    const accented = () => [...container.querySelectorAll("[data-box]")].filter((e) => e.className.includes("border-accent")).map((e) => e.getAttribute("data-box"));
    expect(read()).toEqual(["no list", "no run yet", "idle", "snapshot 101, no row for the day", "not loaded"]);
    expect(accented()).toEqual([]);
    const expected: [string[], string[]][] = [
      [["no list", "task green", "old job appends 0", "a commit adds a 0 row", "0 rides"], ["task", "compute", "table", "dash"]],
      [["no list", "no list, no publish", "our job writes nothing", "snapshot 101, no row for the day", "not loaded"], ["task", "compute", "table", "dash"]],
      [["no list", "alert: day with no row", "our job writes nothing", "snapshot 101, no row for the day", "not loaded"], ["task"]],
      [["list v1: 3 files, 1,180 rides", "alert: day with no row", "our job writes nothing", "snapshot 101, no row for the day", "not loaded"], ["storage"]],
      [["list v1: 3 files, 1,180 rides", "run for v1 succeeds", "writes the day from 101", "snapshot 102, row at v1", "1,180 rides, provisional"], ["task", "compute", "table", "dash"]],
      [["list v2: 4 files, 1,212 rides, complete", "run for v1 succeeds", "writes the day from 101", "snapshot 102, row at v1", "1,180 rides, provisional"], ["storage"]],
      [["list v2: 4 files, 1,212 rides, complete", "run for v2 succeeds", "writes the day from 102", "snapshot 103, row at v2", "1,212 rides, final"], ["task", "compute", "table", "dash"]],
      [["list v2: 4 files, 1,212 rides, complete", "v1 rerun succeeds: stale version", "writes nothing: stored v2 is higher", "snapshot 103, row at v2", "1,212 rides, final"], ["task", "compute"]],
    ];
    for (const [want, changed] of expected) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(read()).toEqual(want);
      expect(accented()).toEqual(changed);
    }
    expect(trace.steps).toHaveLength(8);
    expect(trace.steps.map((s) => s.phase)).toEqual(["morning", "morning", "morning", "publish", "publish", "correct", "correct", "correct"]);
    expect(body()).toMatch(/simulated/);
    // Step 2 rewinds the same night: its caption says it is another job, not the old job undoing its 0.
    expect(trace.steps[1].caption).toMatch(/^Same night, our job instead/);
    // The peak step says what it proves.
    expect(trace.steps[4].caption).toMatch(/commit/);
    // MI-3: a caption is at most 90 characters.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
  });

  it("says what a crash leaves at the steps where a part can die", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="cp" trace={trace}>
        <StepControls playerId="cp" />
        {stage}
      </PlayerProvider>,
    );
    const crash = () => container.querySelector("[data-crash]")!.textContent!;
    const seen: string[] = [];
    for (let i = 0; i < 8; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      seen.push(crash());
    }
    expect(seen[3]).toMatch(/source dies.*nothing is published/);
    expect(seen[4]).toMatch(/before its commit.*snapshot 101.*orphan/);
    expect(seen[6]).toMatch(/after the commit.*2 retries.*writes nothing/);
    // Crash point d, a stale rerun, is the last step itself; its caption says it and no second line repeats it.
    expect(seen[7]).toBe("");
    expect(trace.steps[7].caption).toMatch(/writes nothing.*stale version/);
  });

  it("brings the crash note above the sticky step bar when a step has one, else the last changed box", () => {
    const seen: Element[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) {
      seen.push(this);
    };
    try {
      const { trace, stage } = parts();
      render(
        <PlayerProvider id="cp" trace={trace}>
          <StepControls playerId="cp" />
          {stage}
        </PlayerProvider>,
      );
      const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
      next();
      expect(seen.at(-1)?.getAttribute("data-box")).toBe("dash");
      for (let i = 0; i < 3; i++) next();
      expect(seen.at(-1)?.hasAttribute("data-crash")).toBe(true);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("shows the layers, the choices, the guard, the estimate, five failures and four follow-ups", () => {
    render(<Layers />);
    expect(cells().map((c) => c[0])).toEqual(["Storage", "Table format and catalog", "Compute", "Orchestrator"]);
    for (const words of ["nothing reads or writes", "committed data stays", "tables stay queryable"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Choices />);
    expect(cells().map((c) => c[0])).toEqual(["Layers you assemble", "One bundled service", "Bundled service, your storage"]);
    for (const words of ["several engines", "one SQL engine", "one service that holds the data"]) expect(body(), words).toContain(words);
    cleanup();
    render(<GuardCases />);
    expect(cells()).toEqual([
      ["Higher than this run's", "Any", "Write nothing; the task succeeds and logs stale version"],
      ["Same as this run's", "Same rides and mark", "Nothing to do; the task succeeds"],
      ["Same as this run's", "A different result, or more than one row", "Alert, fail the task, write nothing; the stored rows stay until a person decides"],
      ["Lower, or no row", "Any", "Overwrite the day in one Iceberg commit that validates from the snapshot read"],
    ]);
    cleanup();
    render(<Sizes />);
    expect(cells()).toEqual([
      ["16 running tasks per Dag run, the default", "500 / 16, rounded up = 32", "32 x 6 = 192"],
      ["32, set with max_active_tasks", "500 / 32, rounded up = 16", "16 x 6 = 96"],
    ]);
    for (const words of ["Estimated, assuming", "each into its own table", "32 free task slots", "128", "parallelism"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("keeps the sheet's conditions and settings on the page", () => {
    render(<><Layers /><Choices /><GuardCases /><Sizes /><Failures /><FollowUps /></>);
    const text = mdx() + body();
    for (const words of [
      "only the commit changes what the table is",
      "input list",
      "manifest files are something else",
      "single key is atomic",
      "no atomic update across keys",
      "current metadata",
      "share data through one Iceberg catalog",
      "swapping the table's metadata file pointer",
      "until they refresh",
      "a green task does not show",
      "same outcome on every",
      "latest available",
      "small amounts of data",
      "serializable",
      "validate-from-snapshot-id",
      "no checks",
      "oldest known snapshot",
      "at most 3 times",
      "not loaded",
      "provisional",
      "last 7 days",
      "A day with no list stays unpublished",
      "database storage, compute in virtual warehouses",
      "or in Snowflake storage, which Snowflake manages",
      "default_task_retries",
      "2 retries",
      "partitioned by ride day",
      "one small file per day",
      "max_active_tasks",
      "contend on its commits",
      "max_active_runs",
    ]) expect(text.toLowerCase(), words).toContain(words.toLowerCase());
    expect(mdx()).not.toMatch(/```|<CodeCard|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|the docs|its docs|SELECT /i);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // The sheet states the idea once.
    expect(mdx().match(/only the commit changes what the table is/gi)).toHaveLength(1);
    // PA-2: no countdown phrase on the page.
    expect(text).not.toMatch(/time (left|remaining)|countdown/i);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // W1: the first sentence names no tool.
    expect(openings[0]).not.toMatch(/Snowflake|Iceberg|Airflow|Spark|S3|AWS/);
  });

  it("gives four self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(4);
    for (const words of ["15 minutes", "version 2, 940 rides", "version 1, 900 rides", "stale version", "2 retries", "version 3", "0 retries", "names no files", "marked complete", "0 rides", "versions 3 and 4", "rereads"]) {
      expect(practice, words).toContain(words);
    }
    expect(practice).not.toMatch(/in the walk|as shown|above/i);
  });

  it("links to neighbouring pages and does not repeat their owners", () => {
    for (const slug of ["storage-choices", "object-block-local-storage", "table-formats-compared", "iceberg-one-commit", "readiness-markers-and-triggers", "overwrite-partition-or-table", "concurrency-limits", "airflow-dag-run", "job-sequencing-and-isolation"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
    // Built beside this page in the same batch.
    for (const slug of ["catalogs", "query-engines-over-the-lake"]) expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
  });

  it("draws the idea board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Orchestrator", "Compute", "Commit"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    expect(nodes.length).toBeLessThanOrEqual(10);
    // The Spark job reads the listed files and writes new ones: one wire to storage says both.
    expect(edges.find((e) => e.from === "spark" && e.to === "s3")?.label).toBe("reads, writes");
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      // The ride service writes storage; Airflow writes its task state and starts Spark; Spark writes storage and commits
      // to the catalog; the query engine reads the catalog and storage; the dashboards and the check read the engine; the check tells alerting.
      ["app>s3", "airflow>meta", "airflow>spark", "spark>s3", "spark>catalog", "catalog>engine", "s3>engine", "engine>dash", "engine>check", "check>alert"].sort(),
    );
  });

  it.each([false, true])("crosses no wire with another and shares no arrowhead, narrow=%s", (narrow) => {
    const lines = placeTiers(arch[SLUG], narrow).edges.map(({ edge, points }) => ({ edge, name: `${edge.from}>${edge.to}`, end: points.at(-1)!, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
    expect(lines.length).toBeGreaterThan(0);
    const between = (v: number, a: number, b: number) => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1;
    const crossed = lines.flatMap((a) =>
      lines.flatMap((b) =>
        a !== b && a.runs.some(([p, q]) => Math.abs(p[0] - q[0]) < 0.01 && b.runs.some(([r, s]) => Math.abs(r[1] - s[1]) < 0.01 && between(p[0], r[0], s[0]) && between(r[1], p[1], q[1])))
          ? [`${a.name} x ${b.name}`]
          : [],
      ),
    );
    expect(crossed).toEqual([]);
    // Two arrows into one node never end on the same point.
    const ends = lines.map((l) => `${l.edge.to}@${l.end.map(Math.round).join()}`);
    expect(new Set(ends).size).toBe(ends.length);
  });
});
