// F4 page parts against values worked out by hand from content/claims/f4.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/realtime-analytics-serving";
import { Choices, Failures, FollowUps, Sizes, Stores } from "@/components/stages/realtime-analytics-serving/data";
import { at, clock, closedThrough, entryOf, expiresAt, gigabytesPerYear, inNeither, items, megabytes, requestsPerSecond, seamLagMinutes, seamOf, servedPerSecond, shownFor, side, split, writesPerMinute } from "@/components/stages/realtime-analytics-serving/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "realtime-analytics-serving";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const cells = () => [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));

describe("Real-time analytics serving", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("finds the seam from the lake's entry and splits a request by it (practice 1, 2 and 6)", () => {
    // 10:47 is minute 647; the seam is the next minute, 10:48.
    expect(at(10, 47)).toBe(647);
    expect(clock(seamOf(at(10, 47)))).toBe("10:48");
    // Practice 1: 30 minutes from 10:30 with S = 10:48 is 18 from the lake and 12 from the serving store.
    expect(split(at(10, 30), 30, at(10, 48))).toEqual({ lake: 18, serving: 12 });
    // A seam past the whole range reads it all from the lake; a seam before it reads it all from the serving store.
    expect(split(at(10, 30), 30, at(11, 30))).toEqual({ lake: 30, serving: 0 });
    expect(split(at(10, 30), 30, at(10, 0))).toEqual({ lake: 0, serving: 30 });
    // Practice 2: 10:20 is before 10:48, so the lake answers.
    expect(side(at(10, 20), at(10, 48))).toBe("lake");
    expect(side(at(10, 48), at(10, 48))).toBe("serving");
    // Practice 6: now 13:00, window 120, so the serving store starts at 11:00 and 10:48 to 10:59 is in neither side.
    expect(inNeither(at(10, 48), at(13, 0), 120)).toBe(12);
    expect(inNeither(at(11, 30), at(13, 0), 120)).toBe(0);
  });

  it("closes minutes by the slowest partition and never moves the entry back", () => {
    // Newest event per partition 10:28, 10:27 and 10:31: the smallest is 10:27. 10:24 ends at 10:25, which is 2 minutes behind it.
    expect(clock(closedThrough([at(10, 28), at(10, 27), at(10, 31)], 2))).toBe("10:24");
    // One lagging partition holds the close back.
    expect(clock(closedThrough([at(10, 28), at(10, 12), at(10, 31)], 2))).toBe("10:09");
    // The larger of the newest ancestor entry and the run's own: a backfill keeps 10:24.
    expect(clock(entryOf(at(10, 9), [at(10, 14), at(10, 24)]))).toBe("10:24");
    expect(clock(entryOf(at(10, 30), [at(10, 24)]))).toBe("10:30");
    expect(clock(entryOf(at(10, 9), []))).toBe("10:09");
  });

  it("says zero, still counting or delayed for a minute with no item", () => {
    // Progress 10:29 at 10:30: a missing minute up to 10:29 is zero, later ones are still counting.
    expect(shownFor(at(10, 25), at(10, 29), at(10, 30))).toBe("zero");
    expect(shownFor(at(10, 29), at(10, 29), at(10, 30))).toBe("zero");
    expect(shownFor(at(10, 30), at(10, 29), at(10, 30))).toBe("still counting");
    // Progress is 2 minutes behind: still within the 2-minute limit. 3 behind: delayed.
    expect(shownFor(at(10, 29), at(10, 28), at(10, 30))).toBe("still counting");
    expect(shownFor(at(10, 29), at(10, 27), at(10, 30))).toBe("delayed");
    expect(expiresAt(at(10, 20))).toBe(at(13, 20));
  });

  it("works out the sizing of claim 14 and practice 3 and 5 by hand", () => {
    // 600 x 6 = 3,600 a minute; 3,600 / 60 = 60 a second. 600 x 120 = 72,000 items x 100 bytes = 7.2 MB.
    expect(writesPerMinute(600, 6)).toBe(3_600);
    expect(writesPerMinute(600, 6) / 60).toBe(60);
    expect(items(600, 120)).toBe(72_000);
    expect(megabytes(72_000, 100)).toBeCloseTo(7.2, 5);
    // 600 x 1,440 = 864,000 x 100 bytes = 86.4 MB a day; 86.4 x 365 = 31,536 MB = 31.5 GB.
    expect(items(600, 1_440)).toBe(864_000);
    expect(megabytes(864_000, 100)).toBeCloseTo(86.4, 5);
    expect(gigabytesPerYear(86.4)).toBeCloseTo(31.536, 3);
    // 5,000 / 10 = 500 a second; 8 / 0.2 = 40 a second against it.
    expect(requestsPerSecond(5_000, 10)).toBe(500);
    expect(servedPerSecond(8, 0.2)).toBe(40);
    // 1 + 2 + 10 + 5 = 18 minutes of seam lag before the run and the refresh.
    expect(seamLagMinutes([1, 2, 10, 5])).toBe(18);
    // Practice 3: 1,500 a second on one key against 600 stations is 2.5 a second each.
    expect(1_500 / 600).toBe(2.5);
  });

  it("walks one minute across the seam and accents only what changed", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="f4" trace={trace}>
        <StepControls playerId="f4" />
        {stage}
      </PlayerProvider>,
    );
    const keys = ["files", "lake", "serving", "seam", "dash"];
    const read = () => keys.map((k) => container.querySelector(`[data-value=${k}]`)!.textContent).join(" | ");
    const accented = () => [...container.querySelectorAll("[data-box]")].filter((e) => e.className.includes("border-accent")).map((e) => e.getAttribute("data-box"));
    const files = "s12 at 10:20 has 43 events. Newest event in each partition: 10:28, 10:27, 10:31";
    const served = "s12 at 10:20 is 41. Two events came after the 2-minute allowance and were dropped";
    const lake1 = "snapshot 1, closed through 10:14. No row for 10:20 yet";
    expect(read()).toBe(`${files} | ${lake1} | ${served} | S = 10:15, from snapshot 1 | 10:20 shows 41, from the serving store`);
    expect(accented()).toEqual([]);
    const lake2 = "snapshot 2 commits with the counts and the entry 10:24. 10:20 is 43";
    const unread = "s12 at 10:20 is 41, not read: it is before S";
    const expected = [
      [`${files} | run closes through 10:24: the slowest partition is at 10:27, 2 minutes past the end of 10:24 | ${served} | S = 10:15, from snapshot 1 | 10:20 shows 41, from the serving store`, ["lake"]],
      [`${files} | ${lake2} | ${served} | S = 10:15, from snapshot 1. Snapshot 2 is not indexed yet | 10:20 shows 41, from the serving store`, ["lake", "seam"]],
      [`${files} | ${lake2} | ${unread} | S = 10:25, from snapshot 2 | 10:20 shows 43, from the lake`, ["serving", "seam", "dash"]],
      [`${files} | snapshot 3, from a backfill whose own newest closed minute is 10:09, keeps the entry 10:24 | ${unread} | S = 10:25, from snapshot 3: it did not move back | 10:20 shows 43, from the lake`, ["lake", "seam"]],
    ] as const;
    for (const [want, changed] of expected) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(read()).toBe(want);
      // SA-5: only what changed at this step carries the accent border.
      expect(accented(), want).toEqual(changed);
    }
    expect(trace.steps).toHaveLength(4);
    expect(trace.steps.map((s) => s.phase)).toEqual(["close", "commit", "read", "read"]);
    expect(body()).toMatch(/simulated/);
    // The peak step says what it proves; the last step is the settled one.
    expect(trace.steps[2].caption).toBe("Pinned to snapshot 2, 10:20 comes from the lake, so 41 becomes 43.");
    // MI-3: a caption is one sentence of at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) {
      expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
      expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(step.caption)], step.caption).toHaveLength(1);
    }
  });

  it("shows three stores, the sizing, six failures, the choice and four follow-ups", () => {
    render(<Stores />);
    expect(cells().map((c) => c[0])).toEqual(["DynamoDB", "Interactive warehouse", "Lake table"]);
    expect(cells().every((c) => c.length === 3)).toBe(true);
    expect(cells()[2][2]).toContain("8 statements at once");
    cleanup();
    render(<Choices />);
    expect(cells().map((c) => c[0])).toEqual(["Key-value store", "Interactive warehouse", "Lake table", "OLAP engine"]);
    cleanup();
    render(<Sizes />);
    expect(cells()).toEqual([
      ["Writes to the serving store", "600 x 6 = 3,600 a minute, 60 a second, 60 write units a second"],
      ["Serving store, the 120 minutes the API reads", "600 x 120 = 72,000 items x 100 bytes = 7.2 MB. Expired items stay until DynamoDB deletes them, so the table holds more: each day not yet deleted adds the items and megabytes of the lake row."],
      ["Lake table", "600 x 1,440 = 864,000 items x 100 bytes = 86.4 MB a day, 86.4 MB x 365 = 31.5 GB a year"],
      ["Read requests", "5,000 / 10 = 500 a second"],
      ["Seam lag", "1 + 2 + 10 + 5 = 18 minutes, plus the run and the 30-second refresh: about 19 against 120 retained"],
    ]);
    for (const words of ["Estimated, assuming", "100 bytes", "120 - 19 = 101"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(6);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    expect(asked()[2].answer).toContain("up to 170 minutes");
    expect(asked()[3].answer).toContain("Keep failOnError false");
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
    // W15 and TX-1: no filler, no markdown marks and no provenance wording in what is built.
    expect(body()).not.toMatch(/`|\*\*|\bquiet(ly)?\b|\breal\b|the docs|its docs/i);
  });

  it("keeps the sheet's conditions, settings and protocol on the page", () => {
    render(<><Stores /><Choices /><Sizes /><Failures /><FollowUps /></>);
    const text = mdx() + body();
    for (const words of [
      "only writer of the serving table",
      "only writer of the raw files",
      "only writer of the lake table's data, one run at a time",
      "only between lake runs",
      "at least 1 hour",
      "two jobs never write one table",
      "the whole 2-minute allowance is allowed lateness",
      "fires once, when the watermark passes the window's end",
      "CONTINUE, FIRE (compute) or PURGE (clear the elements)",
      "every 10 seconds",
      "elements behind the watermark are dropped",
      "a put replaces the whole item",
      "no order between requests",
      "setMaxInFlightRequests",
      "50 requests in flight",
      "an older count for a minute can land after a newer one",
      "keeps S and each station's lake minutes in memory",
      "GET_TABLE_VERSIONS` once every 30 seconds",
      "25 requests",
      "400 KB",
      "16 MB",
      "setOverwriteByPartitionKeys",
      "identical hash and range keys",
      "cannot carry conditions",
      "unprocessed items",
      "5000 milliseconds",
      "setFailOnError",
      "3,000 read units and 1,000 write units",
      "WriteKeyRangeThroughputThrottleEvents",
      "5-second runtime limit",
      "minimum auto-suspend is 1 hour",
      "60 seconds",
      "8 statements at once",
      "CommitMetadata",
      "snapshot-property",
      "parent-snapshot-id",
      "AT(VERSION =>",
      "the lake read is pinned",
      "does not keep the snapshot",
      "every 30 seconds by default",
      "never moves S back",
      "so 41 becomes 43",
      "smallest of those values, minus 2 minutes",
      "never publishes a minute with missing files",
      "counts as caught up",
      "even with nothing to write",
      "counts distinct event ids",
      "unreferenced files and no entry",
      "last 24 hours",
      "never corrected",
      "fail the MERGE's commit",
      "the progress item",
      "still counting",
      "never shows zero there",
      "history delayed",
      "minute plus 180 minutes",
      "typically within a few days",
      "a lower count for a moment",
      "2 minutes and 5 seconds",
      "up to 1 minute more when a partition has no events",
      "about 19 against 120 retained",
      "up to 170 minutes",
      "marks a partition idle after 1 minute with no events",
      "If every partition is silent",
      "A stalled partition is marked idle too",
      "WriteKeyRangeThroughputThrottleEvents rises",
      "skip all three",
    ]) expect(text.toLowerCase(), words).toContain(words.toLowerCase());
    // The four read steps keep their order: write the entry, pick the snapshot, read each side, restart if expired.
    const steps = ["**The lake writes the entry.**", "**Each request uses one snapshot.**", "**It reads each side once.**", "**An expired snapshot restarts the request.**"];
    steps.forEach((s, i) => i && expect(mdx().indexOf(s), s).toBeGreaterThan(mdx().indexOf(steps[i - 1])));
    // The page runs nothing: no command or code block, no filler, path or provenance wording.
    expect(mdx()).not.toMatch(/```|<CodeCard|SELECT |scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|the docs|its docs|docs say|\bsimulat/i);
    // The sink states no guarantee and no order, so the page promises no "at least once" and says an older count can land late.
    expect(text).not.toMatch(/at least once/i);
    // The snapshot summary is not a GET_TABLE_VERSIONS column: the step names the metadata as the source of the entry.
    expect(mdx()).toContain("are in the table's metadata, which the API reads from the catalog");
    // Druid, Pinot and ClickHouse are not on the allowed list, so no store here is named from them.
    expect(text).not.toMatch(/Druid|Pinot|ClickHouse/);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // W1: the first sentence names no tool. PA-2: no countdown words.
    expect(openings[0]).not.toMatch(/Kafka|Spark|Flink|Snowflake|DynamoDB|Iceberg/);
    expect(text).not.toMatch(/time (left|remaining)/i);
    // An attribute is not parsed as markdown, so a backtick there would be shown as typed.
    expect(mdx()).not.toMatch(/(question|label)="[^"]*`/);
    // A stray carriage return or a garbled word would show on the page.
    expect(mdx()).not.toMatch(/\u0000|\bides\b/);
  });

  it("gives six self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(6);
    for (const words of [
      "15 minutes",
      "newest closed minute is 10:47",
      "the 30 minutes from 10:30",
      "18 + 12 = 30",
      "10:48 to 10:59, which is 12 minutes",
      "41 in the serving store and 43 in the lake",
      "It shows 43",
      "after its watermark had passed 10:21 plus 2 minutes",
      "keyed by the day, and 1,500 writes of 1 KB",
      "an average of 2.5 writes a second each",
      "failOnError is left at its default",
      "the minutes arrive late",
      "5,000 viewers refresh every 10 seconds",
      "8 / 0.2 = 40 a second against 500",
      "down since 10:48",
      "11:00, which is 13:00 minus 120 minutes",
      "12 minutes, are in neither side",
      "shows no zeros",
    ]) expect(practice, words).toContain(words);
    expect(practice).not.toMatch(/in the walk|as shown|above|simulation|the stage/i);
  });

  it("links to neighbouring pages instead of repeating them", () => {
    const linked = ["batch-stream-or-replay", "windows-and-stream-joins", "event-time-watermarks", "spark-structured-streaming", "flink-state-checkpoints", "kafka-delivery-guarantees", "idempotency-keys", "storage-choices", "distributed-systems", "materialized-datasets", "query-engines-over-the-lake", "late-data-into-closed-partitions", "skew-and-late-data-detection", "catalogs", "governance-access-retention", "streaming-into-iceberg", "stalled-flow-sla-and-lag"];
    expect(linked.length).toBeGreaterThan(10);
    for (const slug of linked) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
  });

  it("draws the board of the parts, one writer for each table and each reader starting at its store", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Lake table", "Seam", "Serving store"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(10);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    // One writer for each table and for the raw files; the API writes neither table.
    const into = (id: string) => edges.filter((e) => e.kind === "data" && e.to === id).map((e) => e.from);
    expect(into("serving")).toEqual(["streamjob"]);
    expect(into("lake")).toEqual(["lakejob"]);
    expect(into("rawfiles")).toEqual(["rawwriter"]);
    expect(edges.filter((e) => e.from === "api")).toEqual([]);
    expect(edges.map((e) => `${e.from}>${e.to}:${e.label}`).sort()).toEqual(
      // The app emits to the topic; the stream job and the raw-file writer read it; each reader of a store starts at the store, and the API reads the lake through the warehouse.
      ["app>topic:emits", "topic>rawwriter:reads", "rawwriter>rawfiles:writes", "topic>streamjob:reads", "rawfiles>lakejob:reads", "streamjob>serving:writes", "lakejob>lake:writes", "serving>api:reads", "lake>warehouse:reads", "warehouse>api:reads"].sort(),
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
