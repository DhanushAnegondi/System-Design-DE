// C3 page parts: what the reader sees, against values worked out by hand from content/claims/c3.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/spark-structured-streaming";
import { Failures, FollowUps, SinkChoices, Sizes } from "@/components/stages/spark-structured-streaming/data";
import { batches, perTrigger, sink } from "@/components/stages/spark-structured-streaming/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "spark-structured-streaming";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));

describe("spark structured streaming", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("computes the sheet's hand checks", () => {
    expect(perTrigger(2000, 60)).toBe(120_000);
    expect(perTrigger(500, 7200)).toBe(3_600_000);
    expect(perTrigger(400, 30)).toBe(12_000);
    expect(batches(3_600_000, 300_000, 30_000)).toBe(14);
    // A limit at or under what arrives never clears the backlog.
    expect(batches(3_600_000, 30_000, 30_000)).toBe(Infinity);
    expect(batches(3_600_000, 20_000, 30_000)).toBe(Infinity);
  });

  it("keeps one row per event id where an appending sink keeps every write", () => {
    expect(sink([["e1", "e2", "e3"], ["e4", "e5", "e6"], ["e4", "e5", "e6"]])).toEqual({ keyed: ["e1", "e2", "e3", "e4", "e5", "e6"], appended: 9 });
    expect(sink([])).toEqual({ keyed: [], appended: 0 });
  });

  it("steps two batches through a crash after the database commit and a rerun", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="c3" trace={trace}>
        <StepControls playerId="c3" />
        {stage}
      </PlayerProvider>,
    );
    const read = (what: string) => container.querySelector(`[data-${what}]`)!.textContent;
    const now = () => [read("recorded"), read("complete"), read("keyed"), read("appended")];
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(now()).toEqual(["none yet", "none yet", "0 rows", "0 rows"]);
    next();
    expect(now()).toEqual(["batch 0", "none yet", "0 rows", "0 rows"]);
    expect(read("offsets")).toBe("partition 0: offsets 0 to 1. partition 1: offset 0.");
    next();
    expect(now()).toEqual(["batch 0", "batch 0", "3 rows", "3 rows"]);
    next();
    expect(now()).toEqual(["batch 1", "batch 0", "3 rows", "3 rows"]);
    expect(read("offsets")).toBe("partition 0: offset 2. partition 1: offsets 1 to 2.");
    next();
    expect(read("query")).toBe("died after the database commit");
    expect(now()).toEqual(["batch 1", "batch 0", "6 rows", "6 rows"]);
    next();
    expect(read("query")).toBe("restarted, ran batch 1 again");
    expect(now()).toEqual(["batch 1", "batch 1", "6 rows", "9 rows"]);
    expect(body()).toMatch(/simulated/);
  });

  it("shows the sink choices, the sizes, five failures and four follow-ups", () => {
    render(<><SinkChoices /><Sizes /></>);
    const rows = document.querySelectorAll("tbody tr");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(5);
    for (const words of ["foreachBatch", "PostgreSQL", "Delta Lake", "Kafka sink", "120,000", "3,600,000", "300,000", "270,000", "13.3", "14 batches", "no limit", "retention", "Assum"]) {
      expect(body(), words).toContain(words);
    }
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    // The restarted query meets the same records again, and a new checkpoint needs a stated start.
    for (const words of ["startingOffsets", "earliest", "still waiting"]) expect(body(), words).toContain(words);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("keeps the sheet's narrowed promises and settings", () => {
    const text = mdx();
    for (const words of [
      "series of small batch jobs",
      "as soon as the previous one has completed",
      "no batch starts",
      "available-now",
      "`checkpointLocation`",
      "HDFS (Hadoop Distributed File System)",
      "never shared",
      "write-ahead",
      "can be processed and written again",
      "read again",
      "commits no offsets",
      "`startingOffsets`",
      "`latest`",
      "`failOnDataLoss`",
      "`foreachBatch`",
      "at least once",
      "staging table",
      "new random id",
      "`ON CONFLICT DO NOTHING`",
      "Read Committed",
      "held in a rejects table",
      "cannot bring back input that was never read",
      "raises before committing",
      "outside that transaction",
      "does not enforce",
      "`txnAppId`",
      "`txnVersion`",
      "`spark.sql.shuffle.partitions`",
      "maxOffsetsPerTrigger",
      "does not support exactly-once",
    ]) expect(text + readFileSync(join(process.cwd(), `src/components/stages/${SLUG}/data.tsx`), "utf-8"), words).toContain(words);
    expect(text).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b/i);
    expect(text.match(/^## /gm)!.length).toBeGreaterThan(0);
    expect(text.match(/^## /gm)!.length).toBeLessThanOrEqual(7);
  });

  it("gives five self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["20 minutes", "400 events a second", "30 seconds", "12,000", "500 rows", "0 rows", "stored again", "`startingOffsets`", "skipped", "latest offsets"]) {
      expect(practice, words).toContain(words);
    }
  });

  it("repairs expired input only from a complete retained history, between stated bounds", () => {
    render(<Failures />);
    const repair = (label: string) => asked().find((f) => f.question === label)!.answer;
    for (const words of ["only if", "every event", "earliest", "overlap", "unrecoverable"]) {
      expect(repair("Wanted offsets have expired"), words).toContain(words);
    }
    for (const words of ["Wanted offsets have expired", "new checkpoint"]) {
      expect(repair("The checkpoint is deleted or moved"), words).toContain(words);
    }
    expect(arch[SLUG].nodes.find((n) => n.id === "api")!.job).toMatch(/every event.+longer than/);
  });

  it("states what the practice recovery needs, and each question stands alone", () => {
    const practice = mdx().split('data-section="practice"')[1];
    const question = (number: number) => practice.split(`<Reveal question="${number}. `)[1].split("</Reveal>")[0];
    const [asks] = question(3).split('">');
    for (const words of ["500 rows", "committed", "before the batch is recorded complete", "no unique key"]) expect(asks, words).toContain(words);
    expect(asks).not.toMatch(/same crash/);
    for (const words of ["another new checkpoint", "offset 100", "still holds", "ride API"]) expect(question(4), words).toContain(words);
    render(<Sizes />);
    expect(body()).not.toMatch(/\breal\b/i);
  });

  it("draws one micro-batch and a production board of ten parts with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Record offsets", "Run and write", "Mark complete"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(10);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    expect(nodes.find((n) => n.id === "topic")?.icon).toBe("kafka");
    expect(nodes.find((n) => n.id === "query")?.icon).toBe("spark");
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      ["app>api", "api>topic", "topic>query", "query>checkpoint", "query>db", "query>errors", "db>report", "report>ops", "topic>monitor", "query>monitor", "db>monitor"].sort(),
    );
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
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

  it("links to the pages that own the neighbouring topics", () => {
    for (const slug of ["kafka-delivery-guarantees", "spark-batch-shuffle", "idempotency-keys"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
    }
  });
});
