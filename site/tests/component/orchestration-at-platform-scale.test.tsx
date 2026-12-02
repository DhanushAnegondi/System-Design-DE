// E6 page parts against values worked out by hand from content/claims/e6.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/orchestration-at-platform-scale";
import { Choices, Failures, FollowUps, Sizes } from "@/components/stages/orchestration-at-platform-scale/data";
import { atOnce, backfillCeiling, plan, publishes, waves } from "@/components/stages/orchestration-at-platform-scale/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "orchestration-at-platform-scale";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const cells = () => [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));

describe("Platform orchestration", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("works out the slot arithmetic of claims 14 and 15 and the practice cases", () => {
    // Claim 14: 120 tasks, 32 slots: 3.75 -> 4 waves; in one Dag run 16 at once: 7.5 -> 8 waves.
    expect(waves(120, 32)).toBe(4);
    expect(waves(120, atOnce(32, 16))).toBe(8);
    // Claim 15: a reload of 90 days at 8 runs is 11.25 -> 12 waves; the burst keeps 24 slots: 5 waves; at 3 runs 29 slots is still 5 waves.
    expect(waves(90, 8)).toBe(12);
    expect(waves(120, 32 - 8)).toBe(5);
    expect(waves(120, 32 - 3)).toBe(5);
    // Four waves need 30 slots, so the backfill gets 2, and 90 days at 2 runs is 45 waves.
    expect(backfillCeiling(32, 120, 4)).toBe(2);
    expect(waves(90, 2)).toBe(45);
    // Practice 2: 26 slots leave 5 waves; practice 4: the smallest of 32, 16 and 8.
    expect(waves(120, 32 - 6)).toBe(5);
    expect(atOnce(32, 16, 8)).toBe(8);
  });

  it("publishes a version only when it is higher than the ready row's", () => {
    // Practice 3: a late run that built version 1 meets version 2.
    expect(publishes(2, 1)).toBe(false);
    expect(publishes(2, 2)).toBe(false);
    expect(publishes(2, 3)).toBe(true);
    expect(publishes(undefined, 1)).toBe(true);
  });

  it("reads every newer ready row and builds only days where every input is ready and none went back", () => {
    // Practice 1: rides for 6, 7, 8 March and fares for 6 and 7 only; nothing built yet.
    expect(plan({ rides: { "6": 1, "7": 1, "8": 1 }, fares: { "6": 1, "7": 1 } }, {})).toEqual({ read: ["6", "7", "8"], build: ["6", "7"], waiting: ["8"] });
    const done = { "6": { rides: 1, fares: 1 }, "7": { rides: 1, fares: 1 } };
    // A later fares row for 8 March: only that day is newer, and it is built.
    expect(plan({ rides: { "6": 1, "7": 1, "8": 1 }, fares: { "6": 1, "7": 1, "8": 1 } }, done)).toEqual({ read: ["8"], build: ["8"], waiting: [] });
    // A correction is a higher version of one input: that day is rebuilt.
    expect(plan({ rides: { "6": 1, "7": 2 }, fares: { "6": 1, "7": 1 } }, done)).toEqual({ read: ["7"], build: ["7"], waiting: [] });
    // The same versions again build nothing; an input behind the record is refused even when another is ahead.
    expect(plan({ rides: { "6": 1, "7": 1 }, fares: { "6": 1, "7": 1 } }, done).build).toEqual([]);
    expect(plan({ rides: { "7": 1 }, fares: { "7": 2 } }, { "7": { rides: 2, fares: 1 } })).toEqual({ read: ["7"], build: [], waiting: [] });
  });

  // The stage: the two ready-row lists, the finance run and finance's record.
  it("walks three published days to one finance run that builds them and records the versions", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="e6" trace={trace}>
        <StepControls playerId="e6" />
        {stage}
      </PlayerProvider>,
    );
    const read = () => ["rides", "fares", "run", "record"].map((k) => container.querySelector(`[data-value=${k}]`)!.textContent).join(" | ");
    const accented = () => [...container.querySelectorAll("[data-box]")].filter((e) => e.className.includes("border-accent")).map((e) => e.getAttribute("data-box"));
    expect(read()).toBe("none yet | none yet | not started | nothing built");
    expect(accented()).toEqual([]);
    const expected = [
      ["6 Mar, version 1 | none yet | waiting: fares has not updated | nothing built", ["rides", "run"]],
      ["6, 7, 8 Mar, version 1 | none yet | waiting: fares has not updated | nothing built", ["rides"]],
      ["6, 7, 8 Mar, version 1 | 6, 7, 8 Mar, version 1 | one run starts, both assets updated | nothing built", ["fares", "run"]],
      ["6, 7, 8 Mar, version 1 | 6, 7, 8 Mar, version 1 | reads ready rows newer than its record: 6, 7, 8 Mar | nothing built", ["run"]],
      ["6, 7, 8 Mar, version 1 | 6, 7, 8 Mar, version 1 | built 6, 7, 8 Mar, where both inputs are ready | nothing built", ["run"]],
      ["6, 7, 8 Mar, version 1 | 6, 7, 8 Mar, version 1 | built 6, 7, 8 Mar, where both inputs are ready | 6, 7, 8 Mar: rides version 1, fares version 1", ["record"]],
    ] as const;
    for (const [want, changed] of expected) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(read()).toBe(want);
      // SA-5: only what changed at this step carries the accent border.
      expect(accented(), want).toEqual(changed);
    }
    expect(trace.steps).toHaveLength(6);
    expect(trace.steps.map((s) => s.phase)).toEqual(["publish", "publish", "merge", "compare", "build", "build"]);
    expect(body()).toMatch(/simulated/);
    // The peak step says what it proves; the last step is the settled one.
    expect(trace.steps[2].caption).toBe("Both assets have updated, so one finance run starts, not one per day.");
    expect(trace.steps.at(-1)!.caption).toMatch(/refused/);
    // MI-3: a caption is at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
  });

  it("shows the choices, the estimate by hand, six failures and four follow-ups", () => {
    render(<Choices />);
    expect(cells().map((c) => c[0])).toEqual(["An asset event", "A sensor on another Dag", "One shared Airflow", "One Airflow per team"]);
    cleanup();
    render(<Sizes />);
    expect(cells()).toEqual([
      ["no reload", "32", "4 waves, 20 minutes", "none"],
      ["8 at once", "24", "5 waves, 25 minutes", "12 waves, 240 minutes"],
      ["3 at once", "29", "5 waves, 25 minutes", "30 waves, 600 minutes"],
      ["2 at once", "30", "4 waves, 20 minutes", "45 waves, 900 minutes"],
    ]);
    for (const words of ["Estimated, assuming", "one scheduler", "120 tasks of 5 minutes", "ceil(120/32) = 4 waves", "ceil(120/16) = 8 waves", "40 minutes", "completed", "ceil(120/29) is still 5 waves", "30 slots", "at most 2", "pause the reload", "not the 128 in default_pool", "not a measured run time"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(6);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    const paused = asked()[2].answer;
    for (const words of ["no asset event and no failure", "outside check", "Keep paused", "unpaused", "we read that"]) expect(paused, words).toContain(words);
    expect(asked()[0].answer).toContain("every input ready row newer than its record");
    expect(asked()[5].answer).toContain("producer team on the asset");
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
    expect(body()).toContain("owner of the scarce system sizes its pool");
    // W15 and TX-1: no filler, no markdown marks and no provenance wording in what is built.
    expect(body()).not.toMatch(/`|\*\*|\bquiet(ly)?\b|\breal\b|the docs|its docs/i);
  });

  it("keeps the sheet's conditions, settings and protocol on the page", () => {
    render(<><Choices /><Sizes /><Failures /><FollowUps /></>);
    const text = mdx() + body();
    for (const words of [
      "an Airflow asset update, says",
      "the ready row says what is ready",
      "ready row",
      "worker slot",
      "only if the producing task succeeds",
      "one run for each event by default",
      "max_active_runs",
      "runs after all of them have updated",
      "still runs once",
      "one run is not one day",
      "never on the latest",
      "records it against its Dag run id",
      "retry reads it back",
      "never replacing them",
      "only if the version is higher",
      "refused",
      "7 days",
      "every input ready row newer than that record",
      "every input version is at least the recorded one and at least one is higher",
      "or if nothing is recorded yet",
      "an older version that finishes later is refused",
      "2 retries",
      "default is 0",
      "never as zero",
      "marks a day complete with no rides",
      "a daily sweep",
      "same Dag on a timetable",
      "on call",
      "ready time",
      "data contracts",
      "credentials",
      "all Dag authors have access to all Dags",
      "experimental and in preview",
      "task-level isolation",
      "producer_teams",
      "separate deployments",
      "Missing Runs",
      "All Runs",
      "running or queued",
      "dry run lists the dates",
      "main lever",
      "not deprioritised",
      "newest first",
      "depend on the past",
      "deletion list",
      "default_pool",
      "128 slots",
      "no team",
      "one pool for each scarce system",
      "not a strict order",
      "reserve capacity",
      "parallelism",
      "max_map_length",
      "more than one scheduler",
      "dagbag_import_timeout",
      "max_consecutive_failed_dag_runs_per_dag",
      "never pauses",
      "Deadline alerts",
      "cannot report a run that was never created",
    ]) expect(text.toLowerCase(), words).toContain(words.toLowerCase());
    // The five publish rules keep their order: take the version, write beside, check, then the guarded ready row.
    const steps = ["Closed input", "Take a version once", "One writer", "Write beside, then check", "Publish in one transaction"];
    steps.forEach((s, i) => i && expect(mdx().indexOf(s), s).toBeGreaterThan(mdx().indexOf(steps[i - 1])));
    // No command, query or code block on this page (sheet); no filler, path or provenance wording.
    expect(mdx()).not.toMatch(/```|<CodeCard|SELECT |scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|the docs|its docs|docs say/i);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // W1: the first sentence names no tool. PA-2: no countdown words.
    expect(openings[0]).not.toMatch(/Airflow|Spark|Dag/);
    expect(text).not.toMatch(/time (left|remaining)/i);
    // An attribute is not parsed as markdown, so a backtick there would be shown as typed.
    expect(mdx()).not.toMatch(/(question|label)="[^"]*`/);
  });

  it("gives four self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(4);
    for (const words of ["15 minutes", "AND condition", "6, 7 and 8 March", "6 and 7 March only", "One run", "8 March stays not ready", "both assets must update again", "120 tasks of 5 minutes", "parallelism 32", "max_active_runs 6", "32 - 6 = 26", "ceil(120/26) = 5", "25 minutes", "ceil(120/4) = 30", "max_active_runs 2 at most", "Version 2 of 8 March", "Refuse the ready-row update", "superseded", "40 tasks", "pool of 8 slots", "min(32, 16, 8) = 8"]) {
      expect(practice, words).toContain(words);
    }
    expect(practice).not.toMatch(/in the walk|as shown|above|simulation/i);
  });

  it("links to neighbouring pages instead of repeating them", () => {
    for (const slug of ["airflow-dag-run", "concurrency-limits", "job-sequencing-and-isolation", "readiness-markers-and-triggers", "data-platform-layers", "overwrite-partition-or-table", "data-contracts", "pipeline-tests-write-audit-publish"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
    // Built beside this page: only the link is checked.
    expect(mdx()).toContain("](/concepts/governance-access-retention/)");
    expect(mdx()).toContain("](/questions/two-year-backfill/)");
  });

  it("draws the signal board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Signal", "Compare", "Build"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(8);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      // Ingestion sets the ready row and updates the asset; Airflow starts the consumers; each arrow from the ready row ends at a reader (the
      // consumers, the status app, the deadline check); the consumers submit to Spark, which writes the versioned rows. The consumers' own
      // ready rows are in the ready node's text.
      ["ingest>ready", "ready>consumers", "ingest>airflow", "airflow>consumers", "ready>app", "ready>check", "consumers>spark", "spark>tables"].sort(),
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
