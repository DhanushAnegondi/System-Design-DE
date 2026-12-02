// D2 page parts against values worked out by hand from content/claims/d2.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/pipeline-tests-write-audit-publish";
import { Choices, Crashes, Failures, FollowUps, Sizes } from "@/components/stages/pipeline-tests-write-audit-publish/data";
import { backfillMinutes, stagingBytes } from "@/components/stages/pipeline-tests-write-audit-publish/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "pipeline-tests-write-audit-publish";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));

describe("Tests and publish gates", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // 2,000,000 x 200 = 400,000,000; x 3 = 1,200,000,000; 20,000,000 x 200 = 4,000,000,000; 365 x 4 = 1,460 min = 24.3 h (claims 21, 22).
  it("works out the staging copy and the backfill time of the estimate", () => {
    expect(stagingBytes(2_000_000, 200, 1)).toBe(400_000_000);
    expect(stagingBytes(2_000_000, 200, 3)).toBe(1_200_000_000);
    expect(stagingBytes(20_000_000, 200, 1)).toBe(4_000_000_000);
    expect(backfillMinutes(365, 4)).toBe(1_460);
    expect(Math.round((backfillMinutes(365, 4) / 60) * 10) / 10).toBe(24.3);
    render(<Sizes />);
    for (const words of ["Estimat", "400,000,000", "400 MB", "1,200,000,000", "1.2 GB", "1,460", "24.3 hours", "4 GB", "yields"]) expect(body(), words).toContain(words);
  });

  // The sheet's stage table, step by step, with the crash rows of "Crash points": staging, main, a load that writes
  // straight to main, and the verdict.
  it("walks one night through staging, an audit, a crash and the publish", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="d2" trace={trace}>
        <StepControls playerId="d2" />
        {stage}
      </PlayerProvider>,
    );
    const text = (what: string) => container.querySelector(`[data-${what}]`)!.textContent;
    const row = () => [text("staging"), text("main"), text("direct"), text("verdict")];
    const expected = [
      ["nothing yet", "nothing yet", "nothing yet", "none"],
      ["none", "2026-11-27", "2026-11-27", "2026-11-27: pass"],
      ["attempt 1: 297 rides", "2026-11-27", "2026-11-28, 297 rides", "none yet"],
      ["attempt 1: 297 rides", "2026-11-27", "2026-11-28, 297 rides, wrong", "fail, held"],
      ["attempt 2: 300 rides", "2026-11-27", "2026-11-28, 300 rides; 297 was already read", "none yet"],
      ["attempt 2: 300 rides", "2026-11-27", "2026-11-28, 300 rides", "pass"],
      ["attempt 2: 300 rides", "2026-11-27", "2026-11-28, 300 rides", "pass, not published"],
      ["attempt 2: 300 rides", "2026-11-28, 300 rides", "2026-11-28, 300 rides", "pass, published"],
      ["attempt 2: 300 rides", "2026-11-28, 300 rides", "2026-11-28, 300 rides", "pass, published"],
    ];
    expect(row()).toEqual(expected[0]);
    expect(screen.getByRole("group", { name: "Step controls" })).toBeTruthy();
    for (const want of expected.slice(1)) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(row()).toEqual(want);
    }
    expect(trace.steps).toHaveLength(8);
    expect(body()).toMatch(/simulated/);
    // MI-3: a caption is at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
    // PE-1: the third step is the peak and says what it proves; PE-3: the last step shows the settled state.
    expect(trace.steps[2].caption).toContain("without staging it holds 297");
    expect(trace.steps[7].caption).toContain("changes nothing");
  });

  it("shows the choices, the five crash points, six failures and four follow-ups", () => {
    for (const [Table, rows, words] of [
      [Choices, 4, ["Block in place", "Staging plus one transaction", "Table swap", "Iceberg audit branch", "Isolation of a schema change"]],
      [Crashes, 5, ["half-filled staging", "run publish again", "a partial staging place fails the manifest count", "revision condition stops a second publish"]],
    ] as const) {
      render(<Table />);
      expect(document.querySelectorAll("tbody tr"), String(words[0])).toHaveLength(rows);
      for (const w of words) expect(body(), w).toContain(w);
      cleanup();
    }
    render(<Failures />);
    expect(asked()).toHaveLength(6);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    for (const words of ["new staging place for each attempt", "higher revision", "refuses it", "Our check finds that main moved", "Java API refuses such a fast-forward", "new branch from current main"]) expect(body(), words).toContain(words);
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("keeps the sheet's conditions, settings and numbers on the page", () => {
    const text = mdx();
    for (const words of [
      "write where nobody looks, check exactly that, then switch in one step",
      "`write.wap.enabled`",
      "`spark.wap.branch`",
      "`fast_forward`",
      "`publish_changes`",
      "`cherrypick_snapshot`",
      "`ALTER TABLE ... SWAP WITH`",
      "`waiting`, which shows no number",
      "`warn`",
      "By our reading of dbt's order",
      "blocks downstream",
      "unless the project builds it somewhere else first",
      "invisible to other transactions until it completes",
      "Read Committed",
      "straddle a publish",
      "waits for the first",
      "rechecks its condition on the updated row",
      "after a rollback it goes on with the original row",
      "the end state is always the higher revision",
      "two publishers of the same revision",
      "throws `IllegalArgumentException` otherwise",
      "only where the stored revision is lower",
      "reported as a conflict",
      "an older revision arriving late changes nothing",
      "A day is replaced by zero rows only when the manifest itself says zero and a person confirms",
      "do not say what happens if main moved",
      "one publisher at a time",
      "Branch per attempt",
      "replaces the day",
      "no job writes to main directly",
      "Iceberg form never writes a zero-row day to main, by a job or by hand",
      "a late older revision could publish over it",
      "the day stays as it was",
      "keeps the revision when the day has no rows",
      "append and dynamic overwrite",
      "not kept for ever",
    ]) expect(text, words).toContain(words);
    expect(text).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b/i);
    expect(text.match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...text.matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(text.match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // W1: the first sentence names no tool.
    expect(openings[0]).not.toMatch(/dbt|Iceberg|PostgreSQL|Snowflake|Spark/);
  });

  it("gives five self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["20 minutes", "4 minutes later", "597", "one place for each attempt", "revision 1", "No row changes", "300 rides", "uniqueness and not-null", "count comparison", "fast-forward", "no longer an ancestor of the branch head", "find that writer", "rebuilds the branch from current main"]) {
      expect(practice, words).toContain(words);
    }
  });

  it("links to neighbouring pages that exist", () => {
    for (const slug of ["quality-dimension-checks", "source-target-reconciliation", "data-contracts"]) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
    expect(mdx()).toContain("](/questions/two-year-backfill/)");
    expect(pages.map((p) => p.slug)).toContain("two-year-backfill");
  });

  it("draws the idea board and a production board with each writer", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Write", "Audit", "Publish"]) expect(panel(), words).toContain(words);
    const labels = screen.getAllByRole("tab").map((t) => t.textContent);
    // The production board is the last tab.
    expect(labels.at(-1)).toMatch(/In production/);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    expect(nodes.length).toBeLessThanOrEqual(10);
    // Writers: the app writes the files; the load job reads them and writes staging; the audit job reads staging and the
    // manifest and writes the verdicts; the publisher alone writes main; billing reads main; the alert reads the verdicts.
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      ["app>files", "files>loader", "loader>staging", "staging>audit", "files>audit", "audit>results", "results>publisher", "staging>publisher", "publisher>main", "main>billing", "results>alert"].sort(),
    );
    expect(edges.filter((e) => e.to === "main").map((e) => e.from)).toEqual(["publisher"]);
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
