// E3 page parts against values worked out by hand from content/claims/e3.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/query-engines-over-the-lake";
import { Breaks, Engines, EngineSettings, FollowUps, Sizes } from "@/components/stages/query-engines-over-the-lake/data";
import { clustersFor, inFlight, QUEUE_END, queued, waitSeconds } from "@/components/stages/query-engines-over-the-lake/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "query-engines-over-the-lake";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const cells = () => [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));

describe("Lake query engines", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("works out the queue of one shared warehouse minute by minute", () => {
    // 30 arrive a minute, 4 slots finish 6 each = 24, so 6 more wait each minute of the 10 minute scan.
    expect([queued(0), queued(1), queued(5), queued(10)]).toEqual([0, 6, 30, 60]);
    // After the scan 8 slots finish 48 against 30: 18 fewer each minute, empty after 60 / 18 minutes.
    expect([queued(11), queued(12), queued(13)]).toEqual([42, 24, 6]);
    expect(queued(14)).toBe(0);
    expect(QUEUE_END).toBeCloseTo(13.33, 1);
    // A query that arrives at minute 5 has 30 ahead of it, served at 24 a minute: 75 seconds.
    expect(waitSeconds(5)).toBe(75);
    expect(waitSeconds(0)).toBe(0);
  });

  it("works out queries in flight and the cluster counts", () => {
    // Claim 16: 120 a minute is 2 a second; 2 x 10 = 20 and 2 x 30 = 60.
    expect([inFlight(120, 10), inFlight(120, 30)]).toEqual([20, 60]);
    // Claim 17: one cluster for every 10 concurrent queries; a part of ten takes a whole cluster.
    expect([clustersFor(20), clustersFor(60), clustersFor(21)]).toEqual([2, 6, 3]);
    // The walk's own rate: 30 a minute of 10 seconds is 5 in flight.
    expect(inFlight(30, 10)).toBe(5);
  });

  it("walks one pool against two from the quiet start to the empty queue", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="cp" trace={trace}>
        <StepControls playerId="cp" />
        {stage}
      </PlayerProvider>,
    );
    const read = () => ["running", "waiting", "warehouse", "athena"].map((k) => container.querySelector(`[data-value="${k}"]`)!.textContent);
    const accented = () => [...container.querySelectorAll("[data-box]")].filter((e) => e.className.includes("border-accent")).map((e) => e.getAttribute("data-box"));
    expect(read()).toEqual(["5 dashboard queries", "0 waiting", "5 dashboard queries, 0 waiting", "no scan yet"]);
    expect(accented()).toEqual([]);
    const expected: [string[], string[]][] = [
      [["the long scan and 4 dashboard queries", "0 waiting, 6 more each minute", "5 dashboard queries, 0 waiting", "runs the long scan"], ["running", "waiting", "athena"]],
      [["the long scan and 4 dashboard queries", "30 waiting; a new one waits 75 s", "5 dashboard queries, 0 waiting", "runs the long scan"], ["waiting"]],
      // At minute 10 the scan has ended in both groups; the one-pool box says so once.
      [["the scan ends; 8 dashboard queries", "60 waiting", "5 dashboard queries, 0 waiting", "the scan has ended"], ["running", "waiting", "athena"]],
      [["8 dashboard queries", "42 waiting", "5 dashboard queries, 0 waiting", "the scan has ended"], ["running", "waiting"]],
      [["5 dashboard queries", "0 waiting", "5 dashboard queries, 0 waiting", "the scan has ended"], ["running", "waiting"]],
    ];
    for (const [want, changed] of expected) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(read()).toEqual(want);
      expect(accented()).toEqual(changed);
    }
    expect(trace.steps).toHaveLength(5);
    expect(trace.steps.map((s) => s.phase)).toEqual(["scan", "scan", "scan", "drain", "drain"]);
    expect(body()).toMatch(/simulated/);
    // The peak step says what it proves.
    expect(trace.steps[2].caption).toMatch(/same scan.*queue.*none/i);
    // MI-3: a caption is at most 90 characters.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
  });

  it("prints the walk's assumptions beside the stage", () => {
    const { trace, stage } = parts();
    render(
      <PlayerProvider id="cp" trace={trace}>
        {stage}
      </PlayerProvider>,
    );
    for (const words of ["Assumed", "30 queries a minute", "10 seconds", "concurrency level of 8", "10 minutes", "4 dashboard queries", "first come, first served"]) {
      expect(body(), words).toContain(words);
    }
  });

  it("shows four kinds of engine, six failures, the sizes and four follow-ups", () => {
    render(<Engines />);
    expect(cells().map((c) => c[0])).toEqual(["Serverless service", "Sized warehouses", "Own cluster", "In process"]);
    for (const words of ["Athena", "Snowflake, Databricks SQL", "DuckDB", "workgroups and quotas", "size, maximum clusters, timeouts", "applications and scheduler", "one process"]) expect(body(), words).toContain(words);
    // The isolation half is section 4 of the page, so the table keeps only what you manage.
    expect(cells().map((c) => c.length)).toEqual([4, 4, 4, 4]);
    cleanup();
    render(<Breaks />);
    expect(asked()).toHaveLength(6);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    for (const words of ["TooManyRequestsException", "backoff", "queue timeout", "snapshot ID", "refresh", "date range"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Sizes />);
    // 120 a minute is 2 a second.
    expect(cells()).toEqual([
      ["10 seconds", "2 x 10 = 20", "20 / 10 = 2"],
      ["30 seconds", "2 x 30 = 60", "60 / 10 = 6"],
    ]);
    for (const words of ["Estimated, assuming", "120 dashboard queries a minute", "Peaks are higher", "classic and pro", "Peak Queued Queries", "1,000", "256 DPUs", "128", "4 DPUs", "our choice"]) expect(body(), words).toContain(words);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
    cleanup();
    render(<EngineSettings />);
    for (const words of ["workgroups", "240 minutes", "MAX_CONCURRENCY_LEVEL", "STATEMENT_QUEUED_TIMEOUT_IN_SECONDS", "spark.scheduler.mode", "Multi-cluster", "Enterprise"]) expect(body(), words).toContain(words);
  });

  it("keeps the sheet's conditions on the page", () => {
    render(<><Engines /><Breaks /><Sizes /><FollowUps /><EngineSettings /></>);
    const text = mdx() + body();
    for (const words of [
      "share the table, split the compute",
      "check what is still shared",
      "One writer",
      "snapshot ID",
      "no answer",
      "keeps each answer with the time it was read",
      "queue timeout on the dashboard warehouse",
      "after a refresh that follows the last commit",
      "capacity reservation",
      "spark.cores.max",
      "not loaded, not 0",
      "does not give a second quota",
      "running and queued",
      "do not count towards",
      "10 hours",
      "does not share compute",
      "in general",
      "default is 8",
      "no queue timeout",
      "first in, first out",
      "own executor processes",
      "does not cap",
      "one process read and write",
      "Quack",
      "as of its last refresh",
      "every 30 seconds",
      "turned on",
      "before that snapshot expires",
      "11,000",
      "lock question",
      "TooManyRequestsException",
    ]) expect(text.toLowerCase(), words).toContain(words.toLowerCase());
    expect(mdx()).not.toMatch(/```|<CodeCard|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|the docs|its docs|SELECT /i);
    // E3 prints no price and no speed comparison.
    expect(text).not.toMatch(/\$\d|faster than|cheaper than/i);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    expect(mdx().match(/share the table, split the compute/gi)).toHaveLength(1);
    expect(text).not.toMatch(/time (left|remaining)|countdown/i);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // W1: the first sentence names no tool.
    expect(openings[0]).not.toMatch(/Athena|Snowflake|Spark|Iceberg|DuckDB|Databricks|AWS/);
  });

  it("gives four self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(4);
    for (const words of ["15 minutes", "300 queries a minute", "6 seconds", "30", "12 seconds", "60", "quota of 25", "20 are running", "5 queued", "Refused", "1,000 rides", "1,012", "one snapshot ID"]) {
      expect(practice, words).toContain(words);
    }
    expect(practice).not.toMatch(/in the walk|as shown|above/i);
  });

  it("links to neighbouring pages and does not repeat their owners", () => {
    for (const slug of ["data-platform-layers", "catalogs", "table-formats-compared", "concurrency-limits", "job-sequencing-and-isolation", "sql-execution-performance", "warehouse-storage-pruning", "sorting-and-metadata-pruning", "spark-batch-shuffle", "spark-joins-and-aqe"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
  });

  it("draws the idea board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Shared table", "Warehouse", "Workgroup"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    expect(nodes.length).toBeLessThanOrEqual(10);
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      // Spark writes storage and commits to the catalog; each engine reads the catalog then storage; the dashboard asks
      // its warehouse; the scientist asks the workgroup; each engine's metrics go to alerting.
      ["spark>s3", "spark>catalog", "catalog>warehouse", "s3>warehouse", "catalog>athena", "s3>athena", "dash>warehouse", "person>athena", "warehouse>alert", "athena>alert"].sort(),
    );
  });

  it("draws a question as control and cites each node with a card that says what it says", () => {
    const { nodes, edges } = arch[SLUG];
    // A question is a request, not data flowing into the engine: the same relation E2 draws as control.
    expect(edges.filter((e) => e.from === "dash" || e.from === "person").map((e) => e.kind)).toEqual(["control", "control"]);
    const cards = (id: string) => nodes.find((n) => n.id === id)!.cards;
    expect(cards("spark")).toEqual(["iceberg--commit-swaps-metadata-pointer"]);
    expect(cards("catalog")).toEqual(["iceberg--catalog-tracks-current-metadata"]);
  });

  it.each([false, true])("crosses no wire with another and shares no arrowhead, narrow=%s", (narrow) => {
    const lines = placeTiers(arch[SLUG], narrow).edges.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, to: edge.to, end: points.at(-1)!, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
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
    const ends = lines.map((l) => `${l.to}@${l.end.map(Math.round).join()}`);
    expect(new Set(ends).size).toBe(ends.length);
  });
});
