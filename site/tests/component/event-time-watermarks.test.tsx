// C4 page parts against values worked out by hand from content/claims/c4.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/event-time-watermarks";
import { Choices, Failures, FollowUps, Sizes, SparkBatches } from "@/components/stages/event-time-watermarks/data";
import { clock, replay, sizing } from "@/components/stages/event-time-watermarks/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "event-time-watermarks";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const data = () => readFileSync(join(process.cwd(), `src/components/stages/${SLUG}/data.tsx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const events = (...at: number[]) => at.map((minute, i) => ({ id: `e${i + 1}`, at: minute }));

describe("event time and watermarks", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // The sheet's stage table: watermark after each arrival, then the 08:00 window with and without allowed lateness.
  it("works out the sheet's watermarks, counts and drops", () => {
    const all = events(1, 4, 6, 3, 8, 2, 13, 4);
    const after = (n: number, lateness: number) => replay(all.slice(0, n), { size: 5, bound: 2, lateness });
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((n) => clock(after(n, 0).watermark!))).toEqual(["07:59", "08:02", "08:04", "08:04", "08:06", "08:06", "08:11", "08:11"]);
    expect(after(4, 0).windows[0]).toMatchObject({ count: 3, result: null });
    expect(after(5, 0).windows[0].result).toBe(3);
    expect(after(6, 0).windows[0].result).toBe(3);
    expect(after(6, 0).dropped).toEqual(["e6"]);
    expect(after(6, 5).windows[0]).toMatchObject({ result: 4, deleted: false });
    expect(after(7, 5).windows[0].deleted).toBe(true);
    expect(after(7, 5).windows[5].result).toBe(2);
    expect(after(8, 0).dropped).toEqual(["e6", "e8"]);
    expect(after(8, 5).dropped).toEqual(["e8"]);
  });

  it("works out the practice answers and the sizing", () => {
    const six = events(2, 8, 12, 7, 14, 9);
    const strict = replay(six, { size: 10, bound: 3, lateness: 0 });
    expect(strict.windows[0].result).toBe(3);
    expect(strict.dropped).toEqual(["e6"]);
    expect(replay(six, { size: 10, bound: 3, lateness: 5 }).windows[0].result).toBe(4);
    expect(replay(six.slice(0, 5), { size: 10, bound: 3, lateness: 0 }).windows[10].result).toBeNull();
    expect(clock(strict.watermark!, 9)).toBe("09:11");
    expect(sizing()).toEqual({ held: 12, counts: 3000, rows: 144_000, megabytes: 28.8 });
  });

  it("walks the eight events and shows the two settings part at the sixth", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="c4" trace={trace}>
        <StepControls playerId="c4" />
        {stage}
      </PlayerProvider>,
    );
    const read = (what: string) => container.querySelector(`[data-${what}]`)!.textContent;
    const next = (times: number) => {
      for (let i = 0; i < times; i++) fireEvent.click(screen.getByRole("button", { name: "next" }));
    };
    expect(read("watermark")).toBe("none yet");
    next(5);
    expect(read("watermark")).toBe("08:06");
    expect(read("first")).toBe("result 3, deleted");
    next(1);
    expect(read("first")).toBe("result 3, deleted");
    expect(read("dropped")).toBe("e6");
    fireEvent.click(screen.getByRole("radio", { name: "5 minutes" }));
    expect(read("first")).toBe("result 4, still kept");
    expect(read("dropped")).toBe("none");
    next(2);
    expect(read("first")).toBe("result 4, deleted");
    expect(read("second")).toBe("result 2, still kept");
    expect(read("dropped")).toBe("e8");
    expect(body()).toMatch(/simulated/);
  });

  it("gives Spark clock values only, three choices, the sizes, five failures and five follow-ups", () => {
    render(<SparkBatches />);
    expect([...document.querySelectorAll("tbody tr")].map((r) => [...r.querySelectorAll("td")].map((c) => c.textContent))).toEqual([
      ["A", "e1 e2 e3", "none yet"],
      ["B", "e4 e5", "08:04"],
      ["C", "e6", "08:06"],
      ["D", "e7", "08:06"],
    ]);
    cleanup();
    render(<><Choices /><Sizes /></>);
    expect(document.querySelectorAll("tbody tr")).toHaveLength(3);
    for (const words of ["12 minutes", "3,000", "144,000", "28.8 MB", "288 MB", "Estimat", "memory"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    for (const words of ["currentInputWatermark", "withIdleness", "only", "ingest API", "withWatermarkAlignment", "FLIP-27", "numLateRecordsDropped"]) expect(body(), words).toContain(words);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("keeps the sheet's conditions on the page", () => {
    const text = mdx() + data();
    for (const words of [
      "bet that you have waited long enough",
      "up to, not including",
      "Some older events can still arrive",
      "`forBoundedOutOfOrderness`",
      "`WATERMARK FOR`",
      "does not move back",
      "created when its first event arrives",
      "By default",
      "`allowedLateness`",
      "`sideOutputLateData`",
      "only a final result",
      "`withWatermark`",
      "beginning of each trigger",
      "may or may not be counted",
      "cannot change",
      "version, output mode and stateful plan",
      "`withIdleness`",
      "`table.exec.source.idle-timeout`",
      "`spark.sql.streaming.multipleWatermarkPolicy`",
      "not per Kafka partition",
      "overwrite a newer count",
      "one transaction",
      "5 minutes ahead",
    ]) expect(text, words).toContain(words);
    expect(mdx()).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b/i);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
  });

  it("gives five self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["20 minutes", "09:00 to 09:10", "3 minutes", "d 09:07", "f 09:09", "09:11", "answers again with 4", "replace 3 with 4", "09:27", "09:10 to 09:20", "09:12"]) {
      expect(practice, words).toContain(words);
    }
  });

  it("links to neighbouring pages that exist", () => {
    for (const slug of ["spark-structured-streaming", "windowed-deduplication", "late-data-into-closed-partitions", "flink-state-checkpoints"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
    }
  });

  it("draws the watermark board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["See an event", "Move the watermark", "Answer the window"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      ["docks>api", "api>topic", "topic>flink", "topic>writer", "writer>db", "flink>db", "db>nightly", "nightly>db", "db>dash", "dash>web", "flink>monitor", "db>monitor"].sort(),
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
