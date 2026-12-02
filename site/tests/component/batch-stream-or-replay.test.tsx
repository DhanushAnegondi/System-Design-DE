// F1 page parts against values worked out by hand from content/claims/f1.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/batch-stream-or-replay";
import { Choices, Failures, FollowUps, Limits, Sizes } from "@/components/stages/batch-stream-or-replay/data";
import { applies, behindAfter, catchUpSeconds, catchUpSecondsAt, daysLeft, eventsIn, gigabytes, netRate, outlivesReplay, rebuildableFromCompacted, replayableDays, replaysAnything, serving } from "@/components/stages/batch-stream-or-replay/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "batch-stream-or-replay";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const cells = () => [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));

describe("Lambda and Kappa", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("works out the retention and replay arithmetic of claims 15 and 16 by hand", () => {
    // Claim 15: 30 days x 5,000,000 = 150,000,000 events x 500 bytes = 75 GB, 225 GB in 3 copies; 35 days: 175,000,000, 87.5 and 262.5 GB.
    expect(eventsIn(30, 5_000_000)).toBe(150_000_000);
    expect([gigabytes(150_000_000, 500, 1), gigabytes(150_000_000, 500, 3)]).toEqual([75, 225]);
    expect([eventsIn(35, 5_000_000), gigabytes(175_000_000, 500, 1), gigabytes(175_000_000, 500, 3)]).toEqual([175_000_000, 87.5, 262.5]);
    // Claim 16: 5,000,000 / 86,400 = 57.9, rounded to 58 a second, so 5,000 - 58 = 4,942 a second; 150,000,000 / 4,942 = 30,352.9 -> 30,353 s, 8.4 h.
    expect(netRate(5_000, 5_000_000)).toBe(4_942);
    expect(catchUpSeconds(150_000_000, 5_000, 5_000_000)).toBe(30_353);
    expect(30_353 / 3600).toBeCloseTo(8.43, 2);
    // Halfway the job is 150,000,000 - 4,942 x 15,177 = 74,995,266 events behind, and never below zero.
    expect(behindAfter(150_000_000, 5_000, 5_000_000, 15_177)).toBe(74_995_266);
    expect(behindAfter(150_000_000, 5_000, 5_000_000, 40_000)).toBe(0);
    // The oldest record needed is 30 to 31 days old: 35 days kept leaves 5 to 4 days, far more than 8.4 hours; exactly 30 days kept leaves none.
    expect([daysLeft(35, 30), daysLeft(35, 31), daysLeft(30, 30)]).toEqual([5, 4, 0]);
    expect(outlivesReplay(35, 31, 30_353)).toBe(true);
    expect(outlivesReplay(30, 30, 30_353)).toBe(false);
  });

  it("answers the four practice questions the way the sheet does", () => {
    // 1: 7 days kept, defect live 12 days: only 7 days can be replayed.
    expect(replayableDays(7, 12)).toBe(7);
    expect(replayableDays(35, 30)).toBe(30);
    // 2: 40,000,000 / (2,000 - 500) = 26,666.7 -> 26,667 s = 7.4 h.
    expect(catchUpSecondsAt(40_000_000, 2_000, 500)).toBe(26_667);
    expect(26_667 / 3600).toBeCloseTo(7.41, 2);
    // 3: a compacted topic rebuilds the current fare, not the count of changes.
    expect(rebuildableFromCompacted("latest per key")).toBe(true);
    expect(rebuildableFromCompacted("every change")).toBe(false);
    // 4: batch through day 6 and speed holding 6, 7 and 8: batch for up to 6, speed for 7 and 8 only.
    expect(serving(6, [1, 2, 3, 4, 5, 6], [6, 7, 8])).toEqual({ batch: [1, 2, 3, 4, 5, 6], speed: [7, 8] });
    expect(serving(7, [1, 2, 3, 4, 5, 6, 7], [7, 8]).speed).toEqual([8]);
  });

  it("applies a fare correction only when its fare version is higher than the one held", () => {
    // A correction read before its fare: v2 is held, then the old fare v1 arrives and must not undo it.
    expect(applies(undefined, 2)).toBe(true);
    expect(applies(2, 1)).toBe(false);
    expect(applies(2, 2)).toBe(false);
    expect(applies(2, 3)).toBe(true);
  });

  it("starts a new reader at the end unless its engine reads the earliest offset", () => {
    expect(replaysAnything("Kafka consumer")).toBe(false);
    expect(replaysAnything("Spark streaming query")).toBe(false);
    expect(replaysAnything("Flink Kafka source")).toBe(true);
  });

  // The stage: the log, the two jobs and the serving view.
  it("walks a replay beside the live job to the switch and accents only what changed", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="f1" trace={trace}>
        <StepControls playerId="f1" />
        {stage}
      </PlayerProvider>,
    );
    const read = () => ["log", "v1", "v2", "view"].map((k) => container.querySelector(`[data-value=${k}]`)!.textContent).join(" | ");
    const accented = () => [...container.querySelectorAll("[data-box]")].filter((e) => e.className.includes("border-accent")).map((e) => e.getAttribute("data-box"));
    expect(read()).toBe("keeps 35 days | live, writes revenue_v1, wrong for 30 days | not started | reads revenue_v1");
    expect(accented()).toEqual([]);
    const old = "live, writes revenue_v1, wrong for 30 days";
    const log = "keeps 35 days, holds the first affected day, start offsets recorded";
    const expected = [
      [`${log} | ${old} | not started | reads revenue_v1`, ["log"]],
      [`${log} | ${old} | reads from the recorded offsets, 150,000,000 events behind | reads revenue_v1`, ["v2"]],
      [`${log} | ${old} | about 75,000,000 events behind after 4.2 hours | reads revenue_v1`, ["v2"]],
      [`${log} | ${old} | caught up after 8.4 hours, not yet readable | reads revenue_v1`, ["v2"]],
      [`${log} | ${old} | every closed day compared with v1 and with the source's ride count | reads revenue_v1`, ["v2"]],
      [`${log} | still running, for a rollback | every closed day compared with v1 and with the source's ride count | reads revenue_v2 from the first rebuilt day`, ["v1", "view"]],
    ] as const;
    for (const [want, changed] of expected) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(read()).toBe(want);
      // SA-5: only what changed at this step carries the accent border.
      expect(accented(), want).toEqual(changed);
    }
    expect(trace.steps).toHaveLength(6);
    expect(trace.steps.map((s) => s.phase)).toEqual(["check", "replay", "replay", "replay", "compare", "switch"]);
    expect(body()).toMatch(/simulated/);
    // The peak step says what it proves; the last step is the settled one.
    expect(trace.steps[4].caption).toBe("revenue_v2 becomes readable only after every closed day is compared and explained.");
    expect(trace.steps.at(-1)!.caption).toMatch(/rollback/);
    // MI-3: a caption is one sentence of at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) {
      expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
      expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(step.caption)], step.caption).toHaveLength(1);
    }
  });

  it("shows the choices, what the log holds, the estimate, five failures and four follow-ups", () => {
    render(<Choices />);
    expect(cells().map((c) => c[0])).toEqual(["Lambda", "Kappa", "One program, files and stream"]);
    expect(cells()[0][1]).toContain("history the log no longer holds");
    expect(cells()[2][1]).toContain("the same final results in both modes");
    cleanup();
    render(<Limits />);
    expect(cells().map((c) => c[0])).toEqual(["Time", "Size", "Compaction", "Tiered storage"]);
    for (const words of ["168", "retention.ms", "no size limit by default", "per partition", "last value per key", "latest fare", "false by default", "not supported", "cheaper to keep, not longer"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Sizes />);
    expect(cells()).toEqual([
      ["30 days to rebuild", "150,000,000", "75 GB", "225 GB"],
      ["35 days the topic keeps", "175,000,000", "87.5 GB", "262.5 GB"],
    ]);
    for (const words of ["Estimated, assuming", "500 bytes each", "3 copies", "no compression", "5,000,000 / 86,400 = 58 a second", "gains 4,942 a second", "about 30,350 seconds, 8.4 hours", "between 4 and 5 days", "exactly 30 days kept", "does not bring back"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    const deleted = asked()[0].answer;
    for (const words of ["raw files", "bounded run", "no day is built from both", "until they are compared"]) expect(deleted, words).toContain(words);
    const end = asked()[1].answer;
    for (const words of ["empty revenue_v2", "new consumer group or checkpoint", "explicit start offsets", "ignores the start setting", "per-day comparison"]) expect(end, words).toContain(words);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
    expect(asked()[2].answer).toContain("dropped as late");
    // W15 and TX-1: no filler, no markdown marks and no provenance wording in what is built.
    expect(body()).not.toMatch(/`|\*\*|\bquiet(ly)?\b|\breal\b|the docs|its docs/i);
  });

  it("keeps the sheet's conditions, settings and protocol on the page", () => {
    render(<><Choices /><Limits /><Sizes /><Failures /><FollowUps /></>);
    const text = mdx() + body();
    for (const words of [
      "several hours old",
      "two paths for data flow",
      "stores all the incoming data in its raw form",
      "recomputed from it",
      "duplicate computation logic",
      "boundary day",
      "never adds both for one day",
      "provisional until batch publishes",
      "reads B once",
      "one batch cycle",
      "not served by speed",
      "single path",
      "replay the stream",
      "not deleted after they are read",
      "mirrors events to long-term storage",
      "a deadline for reading",
      "retention.bytes",
      "remote.storage.enable",
      "auto.offset.reset",
      "startingOffsets",
      "failOnDataLoss",
      "earliest offset",
      "set the start offsets of `v2` explicitly",
      "jumps to the end",
      "application reset tool",
      "does not reset output topics",
      "appends new results after the old ones",
      "local state",
      "wait behind the replay",
      "processing time",
      "only assuming all of the data has arrived",
      "behind the watermark",
      "delete.retention.ms",
      "24 hours",
      "every schema still in the log",
      "fare_version",
      "dead-letter topic",
      "`v3`",
      "upsert by day",
      "read position together in one checkpoint",
      "restores both",
      "next checkpoint",
      "for the days from the first rebuilt day on",
      "Earlier days are still read from `revenue_v1`",
      "also deleted once past retention.ms",
      "covers the first day to rebuild",
      "record each partition's start offset",
      "ride count from the source",
      "one release step only",
      "rollback",
      "no email, charge or webhook",
      "same final results",
      "not the same final results",
      "deletion list",
      "no rider id",
      "same input",
      "remove duplicates",
    ]) expect(text.toLowerCase(), words).toContain(words.toLowerCase());
    // The six steps keep their order: writers, closed input, provisional, concurrent change, switch, side effects.
    const steps = ["**Writers.**", "**Closed input.**", "**Provisional.**", "**Concurrent change.**", "**Switch.**", "**Side effects.**"];
    steps.forEach((s, i) => i && expect(mdx().indexOf(s), s).toBeGreaterThan(mdx().indexOf(steps[i - 1])));
    // The page runs nothing: no command, query or code block, no filler, path or provenance wording.
    expect(mdx()).not.toMatch(/```|<CodeCard|SELECT |scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|the docs|its docs|docs say/i);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // W1: the first sentence names no tool. PA-2: no countdown words.
    expect(openings[0]).not.toMatch(/Kafka|Spark|Flink|Lambda|Kappa/);
    expect(text).not.toMatch(/time (left|remaining)/i);
    // An attribute is not parsed as markdown, so a backtick there would be shown as typed.
    expect(mdx()).not.toMatch(/(question|label)="[^"]*`/);
  });

  it("gives four self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(4);
    for (const words of ["15 minutes", "keeps 7 days", "live for 12 days", "about the last 7 days", "older 5 days", "raw files", "does not bring back", "40,000,000 events", "2,000 a second", "500 a second", "2,000 - 500 = 1,500", "26,667 seconds", "about 7.4 hours", "compacted by ride_id", "cannot rebuild the number of changes", "current fare of each ride", "published through 6 March", "6, 7 and 8 March", "7 and 8 March only", "no day is counted twice"]) {
      expect(practice, words).toContain(words);
    }
    expect(practice).not.toMatch(/in the walk|as shown|above|simulation/i);
  });

  it("links to neighbouring pages instead of repeating them", () => {
    for (const slug of ["full-and-incremental-loads", "kafka-partitions-offsets-groups", "spark-structured-streaming", "event-time-watermarks", "late-data-into-closed-partitions", "data-contracts", "kafka-partition-sizing", "kafka-delivery-guarantees", "source-target-reconciliation", "versioned-view-swap", "errors-and-replay", "governance-access-retention", "orchestration-at-platform-scale"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
  });

  it("draws the replay board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Log", "Replay", "Switch"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(9);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    // One writer for each table: only its own job has a data edge into it.
    expect(edges.filter((e) => e.kind === "data" && ["t1", "t2"].includes(e.to)).map((e) => `${e.from}>${e.to}`).sort()).toEqual(["v1>t1", "v2>t2"]);
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      // The app writes the topic and the raw files; both jobs read the topic, v2 also the raw files; each job writes its table;
      // the view points at both tables (control, labelled) and the dashboard reads from the view (data runs from the store to its reader). No job writes the view: one release step does.
      ["app>topic", "app>raw", "topic>v1", "topic>v2", "raw>v2", "v1>t1", "v2>t2", "view>t1", "view>t2", "view>dash"].sort(),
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
