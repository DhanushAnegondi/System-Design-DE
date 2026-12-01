// C5 page parts against values worked out by hand from content/claims/c5.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/flink-state-checkpoints";
import { Backends, Choices, Failures, FollowUps, Sizes } from "@/components/stages/flink-state-checkpoints/data";
import { recover, sizing, transactionMinutes } from "@/components/stages/flink-state-checkpoints/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "flink-state-checkpoints";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const data = () => readFileSync(join(process.cwd(), `src/components/stages/${SLUG}/data.tsx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));

describe("Flink state and checkpoints", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("works out the crash case, the practice values and the sizing", () => {
    expect(recover({ count: 40, offset: 100 }, 4)).toEqual({ restored: 40, offset: 100, after: 44, rows: 8 });
    expect(recover({ count: 200, offset: 500 }, 10)).toEqual({ restored: 200, offset: 500, after: 210, rows: 20 });
    expect([transactionMinutes(2, 20, 0), transactionMinutes(2, 20, 1)]).toEqual([22, 23]);
    expect(sizing()).toEqual({ redone: 140_000, arrived: 240_000, backlog: 380_000, seconds: 127, visible: 70, megabytes: 500, rate: 8.3, tenGigabytes: 5, tenRate: 83 });
  });

  // The sheet's stage table, step by step: memory, checkpoint, then what each of the three sinks shows.
  it("walks one crash with three sinks side by side", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="c5" trace={trace}>
        <StepControls playerId="c5" />
        {stage}
      </PlayerProvider>,
    );
    const read = (what: string) => container.querySelector(`[data-${what}]`)!.textContent;
    const row = () => ["state", "checkpoint", "append", "upsert", "txn"].map(read);
    const seven = "7: count 40, next offset 100";
    const eight = "8: count 44, next offset 104";
    const four = "41 42 43 44";
    const expected = [
      ["40", seven, "none since 40", "S7 = 40", "nothing new"],
      ["44", seven, four, "S7 = 44", "nothing new"],
      ["lost", seven, four, "S7 = 44", "nothing new"],
      ["40", seven, four, "S7 = 44", "nothing new"],
      ["44", seven, `${four} ${four}`, "S7 = 41, 42, 43, 44", "nothing new"],
      ["44", eight, `${four} ${four}`, "S7 = 44", "nothing new"],
      ["44", eight, `${four} ${four}`, "S7 = 44", `${four}, once`],
    ];
    expect(row()).toEqual(expected[0]);
    for (const want of expected.slice(1)) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(row()).toEqual(want);
    }
    expect(trace.steps).toHaveLength(6);
    expect(body()).toMatch(/simulated/);
  });

  it("shows three sink choices, two backends, the estimates, six failures and five follow-ups", () => {
    render(<><Choices /><Backends /></>);
    expect([...document.querySelectorAll("table")].map((t) => t.querySelectorAll("tbody tr").length)).toEqual([3, 2]);
    cleanup();
    render(<Sizes />);
    for (const words of ["Estimat", "140,000", "240,000", "380,000", "127 seconds", "70 seconds", "500 MB", "8.3 MB", "5 GB", "83 MB"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(6);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    for (const words of ["does not recover it", "isolated output", "fence", "read_committed", "--allowNonRestoredState", "retention"]) expect(body(), words).toContain(words);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("keeps the sheet's conditions and settings on the page", () => {
    const text = mdx() + data();
    for (const words of [
      "Flink rewinds its memory and its input together",
      "off by default",
      "`enableCheckpointing`",
      "latest completed checkpoint",
      "not rely on offsets committed",
      "managed state once",
      "replayable",
      "`NONE`",
      "`AT_LEAST_ONCE`",
      "`EXACTLY_ONCE`",
      "`isolation.level=read_committed`",
      "`read_uncommitted`",
      "`transactionalIdPrefix`",
      "`transaction.timeout.ms`",
      "`transaction.max.timeout.ms`",
      "15 minutes",
      "no JDBC connector for 2.3",
      "primary key",
      "when a checkpoint starts",
      "Java heap",
      "RocksDB",
      "`execution.checkpointing.dir`",
      "JobManager",
      "Tolerable checkpoint failures",
      "exponential delay",
      "minimum pause",
      "one checkpoint at a time",
      "savepoint",
      "`uid`",
      "max parallelism",
      "processing time only",
      "one live job per target",
      "event id",
      "reads the machine clock",
      "processing-time temporal join",
      "midnight",
      "alignment",
    ]) expect(text, words).toContain(words);
    expect(mdx()).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b/i);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
  });

  it("gives five self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["20 minutes", "next offset 500", "count 200", "500 to 509", "200 and 500", "210", "20 rows", "211", "offset 510", "20 minutes", "22 minutes", "above 23", "`transaction.max.timeout.ms`"]) {
      expect(practice, words).toContain(words);
    }
  });

  it("links to neighbouring pages that exist", () => {
    for (const slug of ["event-time-watermarks", "windows-and-stream-joins", "kafka-delivery-guarantees", "transactional-writes", "spark-structured-streaming", "idempotency-keys"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
  });

  it("draws the idea board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Checkpoint", "Crash", "Restore and replay"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      ["docks>api", "api>topic", "topic>flink", "flink>db", "flink>files", "flink>jm", "db>dash", "dash>web", "flink>monitor", "topic>monitor"].sort(),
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
