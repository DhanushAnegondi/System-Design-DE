// C7 page parts against values worked out by hand from content/claims/c7.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/streaming-into-iceberg";
import { Choices, Failures, FollowUps, Sizes } from "@/components/stages/streaming-into-iceberg/data";
import { day, snapshotsKept, perCommit, minimumFiles } from "@/components/stages/streaming-into-iceberg/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "streaming-into-iceberg";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));

describe("Streaming into Iceberg", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("works out the files, sizes and snapshots of the estimate and the practice", () => {
    expect(day(2000, 100, 4, 1)).toEqual({ commits: 1440, files: 5760, megabytes: 3 });
    expect(day(2000, 100, 4, 5)).toEqual({ commits: 288, files: 1152, megabytes: 15 });
    expect(day(500, 200, 2, 2)).toEqual({ commits: 720, files: 1440, megabytes: 6 });
    expect(day(500, 200, 2, 10)).toEqual({ commits: 144, files: 288, megabytes: 30 });
    expect(perCommit(2000, 100, 1)).toBe(12);
    // 2,000 x 86,400 x 100 bytes is 17.28 GB; at 536,870,912 bytes a file that is 32.2, so at least 33.
    expect(minimumFiles(2000, 100)).toEqual({ gigabytes: 17.3, files: 33 });
    expect([snapshotsKept(1), snapshotsKept(5)]).toEqual([7200, 1440]);
  });

  // The sheet's stage table, step by step: what has arrived, each file's state, what a new reader sees.
  it("walks one writer through commits A, B and C, a crash and a compaction", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="c7" trace={trace}>
        <StepControls playerId="c7" />
        {stage}
      </PlayerProvider>,
    );
    // Chips and files are counted off the screen; the reader and the commit are read-outs.
    const all = (what: string, joiner: string) => [...container.querySelectorAll(`[data-${what}]`)].map((e) => e.textContent).join(joiner) || "none";
    const row = () => [all("arrived", " "), all("file", ", "), all("reader", " "), all("snapshot", " ")];
    const expected = [
      ["none", "none", "empty", "none"],
      ["r1 r2", "f1 open", "empty", "none"],
      ["r1 r2", "f1 committed", "r1 r2", "A"],
      ["r1 r2 r3 r4", "f1 committed, f2 open", "r1 r2", "A"],
      ["r1 r2 r3 r4", "f1 committed, f2 never committed", "r1 r2", "A"],
      ["r1 r2 r3 r4", "f1 committed, f2 never committed, f3 open", "r1 r2", "A"],
      ["r1 r2 r3 r4", "f1 committed, f2 never committed, f3 committed", "r1 r2 r3 r4", "B"],
      ["r1 r2 r3 r4 r5 r6", "f1 committed, f2 never committed, f3 committed, f4 committed", "r1 r2 r3 r4 r5 r6", "C"],
      ["r1 r2 r3 r4 r5 r6", "f1 old snapshots only, f2 never committed, f3 old snapshots only, f4 old snapshots only, f5 committed", "r1 r2 r3 r4 r5 r6", "D (compaction)"],
    ];
    expect(row()).toEqual(expected[0]);
    // The late-ride line keeps its space while hidden, so the controls below never move.
    expect(screen.getByText("r6 ended in an earlier hour").className).toContain("invisible");
    for (const want of expected.slice(1)) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(row()).toEqual(want);
    }
    expect(trace.steps).toHaveLength(8);
    // Which step sits in which phase of the walkthrough.
    expect(trace.steps.map((s) => s.phase)).toEqual(["first", "first", "crash", "crash", "crash", "crash", "later", "later"]);
    expect(body()).toMatch(/simulated/);
    // The late ride is named when it becomes visible.
    expect(screen.getByText("r6 ended in an earlier hour").className).not.toContain("invisible");
    // A crash after the checkpoint completed would recommit on restore, so the step names the earlier crash.
    expect(trace.steps[3].caption).toContain("before its next checkpoint completes");
    // MI-3: a caption is at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
  });

  it("shows three sinks, the estimates, five failures and five follow-ups", () => {
    render(<Choices />);
    expect(document.querySelectorAll("tbody tr")).toHaveLength(3);
    cleanup();
    render(<Sizes />);
    // Cell by cell: "1,440" is both the commits at 1 minute and the snapshots at 5 minutes.
    const cells = [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));
    expect(cells).toEqual([["Commits", "1,440", "288"], ["Files", "5,760", "1,152"], ["About per file", "3 MB", "15 MB"], ["Snapshots kept over 5 days", "7,200", "1,440"]]);
    // 33 holds in binary megabytes only; decimal 512 MB would give 34, so the page states the bytes.
    for (const words of ["Estimat", "17.3 GB", "512 MB (536,870,912 bytes) target would be at least 33 files"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    for (const words of ["elapsedSecondsSinceLastSuccessfulCommit", "last snapshot", "rebuild into a new table", "partial progress", "retention", "never mark those hours final"]) expect(body(), words).toContain(words);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("keeps the sheet's conditions and settings on the page", () => {
    // The page text plus what the data components render, so a phrase left only in a source comment fails.
    render(<><Choices /><Sizes /><Failures /><FollowUps /></>);
    const text = mdx() + body();
    for (const words of [
      "readers see nothing until a commit",
      "checkpoint interval",
      "`writeStream`",
      "checkpoint location",
      "append or complete",
      "create the table before",
      "`iceberg.control.commit.interval-ms`",
      "300,000",
      "30 seconds",
      "exactly-once",
      "does not remove",
      "`elapsedSecondsSinceLastSuccessfulCommit`",
      "1 minute",
      "`write.target-file-size-bytes`",
      "512 MB",
      "`fanout-enabled`",
      "`rewrite_data_files`",
      "`rewrite_manifests`",
      "5 days",
      "`write.metadata.delete-after-commit.enabled`",
      "last snapshot",
      "longer than any write",
      "retry count is 4",
      "must fail",
      "one maintenance operation",
      "`event_id`",
      "format v2",
      "not enforced",
      "appended data only",
      "provisional",
      "never zero",
      "recorded snapshot",
      "7 days",
      "slot report",
      "stores the hour's count",
      "committed since its last run",
      "before its next checkpoint completes",
      "the Flink job's commit age and the topic's lag",
      "every dock on that list has reported",
    ]) expect(text, words).toContain(words);
    expect(mdx()).not.toContain("table properties can change");
    expect(mdx()).not.toContain("The walkthrough at the top shows it");
    expect(text).toContain("Real-time.");
    expect(mdx()).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b/i);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
  });

  it("gives five self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["20 minutes", "500 events a second", "200 bytes", "2 writers", "every 2 minutes", "720", "1,440", "6 MB", "10 minutes", "144", "288", "30 MB", "commit age", "partial progress", "provisional"]) {
      expect(practice, words).toContain(words);
    }
  });

  it("links to neighbouring pages that exist", () => {
    for (const slug of ["flink-state-checkpoints", "event-time-watermarks", "iceberg-one-commit", "small-files-and-compaction"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
  });

  it("draws the idea board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Write files", "Commit", "Readers"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    expect(nodes.length).toBeLessThanOrEqual(10);
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      // The engine reads the catalog, then the files: both are drawn as data into the engine.
      ["docks>api", "api>topic", "topic>job", "job>files", "job>catalog", "maint>files", "maint>catalog", "catalog>engine", "files>engine", "engine>dash", "job>monitor", "topic>monitor"].sort(),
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
