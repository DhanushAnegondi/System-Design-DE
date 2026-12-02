// D7 page parts against values worked out by hand from content/claims/d7.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/streaming-monitoring";
import { Choices, Failures, FollowUps, Questions, Sizes, Together } from "@/components/stages/streaming-monitoring/data";
import { CHECKPOINT, backlog, drainSeconds, failsOverAfter, ageOfOldestUnread, secondsToDrain, stateBytes, writeSeconds } from "@/components/stages/streaming-monitoring/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "streaming-monitoring";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const cells = () => [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));

describe("Streaming monitoring", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("works out the drain times, delays, state sizes and failover counts of the sheet and the practice", () => {
    // 2,000 a second for a 10-minute stop is 1,200,000 records; 2,500 capacity leaves 500 a second: 2,400 s.
    expect(backlog(2000, 600)).toBe(1_200_000);
    expect(drainSeconds(1_200_000, 2500, 2000)).toBe(2400);
    expect(drainSeconds(1_200_000, 2000, 2000)).toBe(Infinity);
    // Practice 1 and 2: 900,000 behind at 500 in and 800 capacity is 3,000 s; at 800 in it never drains.
    expect(drainSeconds(900_000, 800, 500)).toBe(3000);
    expect(drainSeconds(900_000, 800, 800)).toBe(Infinity);
    // A count is not a delay: the same 100,000 records are 50 s of input or about 2.8 hours.
    expect(secondsToDrain(100_000, 2000)).toBe(50);
    expect(secondsToDrain(100_000, 10)).toBe(10_000);
    expect(Math.round((10_000 / 3600) * 10) / 10).toBe(2.8);
    // The oldest unread record is as old as the stop, estimated from a steady input.
    expect(ageOfOldestUnread(1_200_000, 2000)).toBe(600);
    // 1,000,000 keys at 200 bytes is 200 MB; at 50 MB a second 4 s, and ten times the keys 40 s.
    expect(stateBytes(1_000_000, 200)).toBe(200_000_000);
    expect(writeSeconds(stateBytes(1_000_000, 200), 50)).toBe(4);
    expect(writeSeconds(stateBytes(10_000_000, 200), 50)).toBe(40);
    // Flink defaults: a checkpoint is discarded after 10 minutes, and tolerance 0 fails the job on the first failure.
    expect(CHECKPOINT).toEqual({ timeoutMinutes: 10, toleranceDefault: 0, lastDoneMinutesAgo: 8, waitingMinutes: 7 });
    expect(CHECKPOINT.waitingMinutes).toBeLessThan(CHECKPOINT.timeoutMinutes);
    // Practice 4: three timeouts used and five tolerated, so the job survives two more and the third fails it over.
    expect(failsOverAfter(5, 3)).toBe(3);
    expect(failsOverAfter(0, 1)).toBe(0);
  });

  // The sheet's walk: four questions, their reading and verdict at each step.
  it("walks the four readings of the late map and ends settled", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="d7" trace={trace}>
        <StepControls playerId="d7" />
        {stage}
      </PlayerProvider>,
    );
    const rows = () => [...container.querySelectorAll("[data-q]")].map((e) => `${e.getAttribute("data-q")}:${e.getAttribute("data-verdict")}`).join(" ");
    const slow = () => [...container.querySelectorAll("[data-busy]")].map((e) => e.textContent).join(", ") || "none";
    const suspect = () => container.querySelector("[data-suspect]")!.textContent;
    const unread = "input:unknown delay:unknown state:unknown checkpoints:unknown";
    expect([rows(), slow(), suspect()]).toEqual([unread, "none", "none yet"]);
    // MI-2: the chips say which tasks wait and which one works; only the busy one is outlined (accent).
    const slowNow = "source: back pressured 800, window: back pressured 700, sink: busy 990";
    const expected = [
      ["input:warn delay:unknown state:unknown checkpoints:unknown", "none", "none yet"],
      ["input:warn delay:warn state:unknown checkpoints:unknown", "none", "none yet"],
      ["input:warn delay:warn state:unknown checkpoints:unknown", slowNow, "the sink"],
      ["input:warn delay:warn state:ok checkpoints:unknown", slowNow, "the sink"],
      ["input:warn delay:warn state:ok checkpoints:warn", slowNow, "the sink"],
      ["input:warn delay:warn state:ok checkpoints:warn", slowNow, "the sink, then the counts table"],
    ];
    for (const want of expected) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect([rows(), slow(), suspect()]).toEqual(want);
    }
    expect(trace.steps).toHaveLength(6);
    expect(trace.steps.map((s) => s.phase)).toEqual(["delay", "delay", "delay", "recover", "recover", "reading"]);
    expect(body()).toMatch(/simulated/);
    // The checkpoint reading states the default timeout against the minutes waited.
    expect(container.querySelector("[data-q=checkpoints]")!.textContent).toContain("7 of 10 minutes");
    expect([...container.querySelectorAll("[data-busy]")].filter((e) => e.className.includes("border-accent")).map((e) => e.textContent)).toEqual(["sink: busy 990"]);
    // The last read-out names all four readings, the checkpoint warning included, and the suspect.
    expect(trace.steps.at(-1)!.caption).toBe("Input waits, time is late, checkpoints stall, state is steady. Suspect: the sink's store.");
    // MI-3: a caption is at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
  });

  it("shows the question table, three lag measures, the readings, the estimates, six failures and five follow-ups", () => {
    render(<Questions />);
    expect(cells().map((c) => c[0])).toEqual(["Is input waiting?", "How late is event time?", "How much is remembered?", "Can the job recover?"]);
    cleanup();
    render(<Choices />);
    expect(cells().map((c) => c[0])).toEqual(["Group tool", "Consumer metric", "Source metric"]);
    cleanup();
    render(<Together />);
    expect([...document.querySelectorAll("table")].map((t) => t.querySelectorAll("tbody tr").length)).toEqual([4, 3]);
    for (const words of ["one subtask only means skew", "commitsFailed", "alert on absence", "slow sink", "idleness"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Sizes />);
    expect(cells()).toEqual([
      ["Backlog after the stop", "2,000 x 600", "1,200,000 records"],
      ["Drain rate", "2,500 - 2,000", "500 a second"],
      ["Time to drain", "1,200,000 / 500", "2,400 s, 40 minutes"],
      ["Capacity of 2,000 or less", "no spare capacity", "never drains"],
      ["Values held", "1,000,000 x 200 bytes", "200 MB"],
      ["Writing them all", "200 MB / 50 MB a second", "4 s"],
      ["Ten times the keys", "2,000 MB / 50 MB a second", "40 s"],
    ]);
    for (const words of ["Estimat", "retention.ms", "600 s", "never drains"]) expect(body(), words).toContain(words);
    // O-13: the sums and the 1,200,000 that split inside a number at 390 px each sit in one no-wrap span.
    expect([...document.querySelectorAll("td .whitespace-nowrap")].map((e) => e.textContent)).toEqual(["2,000 x 600", "1,200,000", "2,500 - 2,000", "1,200,000 / 500"]);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(6);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    for (const words of ["Estimated, assuming a steady input", "retention.ms", "restart count", "idle timeout", "full size"]) expect(body(), words).toContain(words);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("keeps the sheet's conditions and settings on the page", () => {
    render(<><Questions /><Choices /><Together /><Sizes /><Failures /><FollowUps /></>);
    const text = mdx() + body();
    for (const words of [
      "a green one says nothing about the other three",
      "The ride app sends",
      "Back pressure** is a task waiting",
      "does not affect the offsets in Flink's checkpoints",
      "key and value sizes of keyed state",
      "While the job is down nothing reports the age of the oldest unread record",
      "records-lag-max",
      "published by the consumer, not the broker",
      "current offset, not the committed one",
      "no sample is not zero lag",
      "commit.offsets.on.checkpoint",
      "falls in steps",
      "commitsFailed",
      "pendingRecords",
      "50 seconds",
      "2.8 hours",
      "currentEmitEventTimeLag",
      "watermarkLag",
      "currentInputWatermark",
      "sourceIdleTime",
      "neither reading alone proves the cause",
      "add an idle timeout to the watermark strategy",
      "numLateRecordsDropped",
      "1,000 ms",
      "10%",
      "50%",
      "look downstream",
      "lastCheckpointFullSize",
      "lastCheckpointSize",
      "state.size-track.keyed-state-enabled",
      "numberOfCompletedCheckpoints",
      "numberOfFailedCheckpoints",
      "lastCheckpointDuration",
      "execution.checkpointing.timeout",
      "discarded after 10 minutes",
      "counts as a failure",
      "numRestarts",
      "last subtask",
      "constant back pressure",
      "do not remove the cause",
      "1,200,000",
      "40 minutes",
      "200 MB",
      "unknown",
      "missing is not zero",
      "five minutes",
      "tolerance of 0",
    ]) expect(text, words).toContain(words);
    expect(mdx()).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|the docs|its docs/i);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // The page prints no command, query or code block, so W16 has nothing to run.
    expect(mdx()).not.toMatch(/<CodeCard|SELECT /);
  });

  it("gives five self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["15 minutes", "500 events a second", "800", "900,000", "3,000 s", "50 minutes", "never drains", "15 minutes", "pendingRecords", "03:00", "tolerable checkpoint failure number is set to 5", "10-minute timeout", "third", "numRestarts", "lastCheckpointSize", "incremental", "full size"]) {
      expect(practice, words).toContain(words);
    }
    expect(practice).not.toMatch(/in the walk|as shown|above/i);
  });

  it("links to neighbouring pages that exist", () => {
    for (const slug of ["event-time-watermarks", "flink-state-checkpoints", "streaming-into-iceberg", "windows-and-stream-joins"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
  });

  it("draws the idea board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Input", "Job", "Checkpoints"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    // The two nodes whose card once backed a different sentence: each cites the card that says what the node says.
    expect(nodes.find((n) => n.id === "app")!.cards).toEqual(["kafka--producers-publish-events"]);
    expect(nodes.find((n) => n.id === "counts")!.cards).toEqual(["flink--jdbc-upsert-with-primary-key"]);
    expect(nodes.length).toBeLessThanOrEqual(10);
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      // The app writes the topic; the job reads it and writes the counts and its checkpoints; the exporter reads
      // committed offsets; the job and the exporter report to the metric store; the alarms read it.
      ["app>topic", "topic>job", "job>counts", "job>files", "topic>exporter", "exporter>metrics", "job>metrics", "metrics>alarms"].sort(),
    );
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
