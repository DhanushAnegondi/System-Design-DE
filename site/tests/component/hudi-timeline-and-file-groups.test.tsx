// A4 page parts: what the reader sees, against values worked out by hand from content/claims/a4.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/hudi-timeline-and-file-groups";
import { Cost, Failures, FollowUps, Retention, Types } from "@/components/stages/hudi-timeline-and-file-groups/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "hudi-timeline-and-file-groups";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const EXPERIMENTAL = "currently experimental";
const OFFERS = /optimistic|\bOCC\b/;

/** Steps the stage under one table type and reads what the reader sees after each step. */
function walk(type: "Copy-on-write" | "Merge-on-read") {
  const { trace, stage } = parts();
  const { container } = render(
    <PlayerProvider id="a4" trace={trace}>
      <StepControls playerId="a4" />
      {stage}
    </PlayerProvider>,
  );
  fireEvent.click(screen.getByRole("radio", { name: type }));
  const all = (name: string) => [...container.querySelectorAll(`[data-${name}]`)].map((e) => e.textContent!);
  const seen = () => ({
    files: all("file").join(" | "),
    snapshot: all("snapshot")[0] ?? "-",
    optimized: all("optimized")[0] ?? "-",
    timeline: all("instant").join(" | "),
  });
  const steps = [seen()];
  for (let i = 0; i < 4; i++) {
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    steps.push(seen());
  }
  return steps;
}

describe("hudi timeline and file groups", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("opens on merge-on-read with nothing written", () => {
    const { trace, stage } = parts();
    render(<PlayerProvider id="a4" trace={trace}>{stage}</PlayerProvider>);
    expect(screen.getByRole("radio", { name: "Merge-on-read" }).getAttribute("aria-checked")).toBe("true");
    expect(document.querySelectorAll("[data-file]")).toHaveLength(0);
    expect(body()).toMatch(/simulated/);
  });

  it("walks one file group under merge-on-read: logs, a late read-optimized answer, then compaction", () => {
    const steps = walk("Merge-on-read").slice(1);
    expect(steps.map((s) => s.files)).toEqual([
      "base v1: r2 600",
      "base v1: r2 600 | log 1: r2 300",
      "base v1: r2 600 | log 1: r2 300 | log 2: r2 0",
      "base v1: r2 600 | log 1: r2 300 | log 2: r2 0 | base v2: r2 0",
    ]);
    expect(steps.map((s) => s.snapshot)).toEqual(["600", "300", "0", "0"]);
    expect(steps.map((s) => s.optimized)).toEqual(["600", "600", "600", "0"]);
    expect(steps[3].timeline).toBe("1 delta commit | 2 delta commit | 3 delta commit | 4 commit (compaction)");
    // The old slice stays until cleaning removes it.
    expect(body()).toContain("slice 1, older");
    expect(body()).toContain("slice 2, current");
  });

  it("walks one file group under copy-on-write: a new base file each time, and nothing to compact", () => {
    const steps = walk("Copy-on-write").slice(1);
    expect(steps.map((s) => s.files)).toEqual([
      "base v1: r2 600",
      "base v1: r2 600 | base v2: r2 300",
      "base v1: r2 600 | base v2: r2 300 | base v3: r2 0",
      "base v1: r2 600 | base v2: r2 300 | base v3: r2 0",
    ]);
    expect(steps.map((s) => s.snapshot)).toEqual(["600", "300", "0", "0"]);
    expect(steps.map((s) => s.optimized)).toEqual(["-", "-", "-", "-"]);
    expect(steps[3].timeline).toBe("1 commit | 2 commit | 3 commit");
  });

  it("tabulates the two table types in five rows", () => {
    render(<Types />);
    const rows = [...document.querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.textContent!.trim()));
    expect(rows).toEqual([
      ["An update", "new base file", "added to a log"],
      ["Snapshot query reads", "latest base files", "base files merged with logs"],
      ["Write latency", "higher", "lower"],
      ["Query latency", "lower", "higher"],
      ["Compaction", "not applicable", "needed"],
    ]);
  });

  it("computes the cost of scattered updates and the retention time from the stated assumptions", () => {
    // 1,000 x 120 MB = 120,000 MB = 120 GB; 1,000 x 1 kB = 1 MB; ten times: 1.2 TB and 10 MB.
    render(<Cost />);
    expect(body()).toMatch(/Estimated, assuming 1,000 rides.*120 MB/);
    for (const words of ["120 GB", "about 1 MB", "1.2 TB", "10 MB", "one file"]) expect(body(), words).toContain(words);
    cleanup();
    // 10 commits x 10 minutes = 100 minutes; x 1 minute = 10 minutes.
    render(<Retention />);
    expect(body()).toMatch(/Estimated, assuming/);
    expect(body()).toContain("100 minutes");
    expect(body()).toContain("10 minutes");
  });

  it("lists four breakages with notice and repair, and five follow-ups", () => {
    render(<Failures />);
    const failures = asked();
    expect(failures.map((f) => f.question)).toEqual([
      "Compaction falls behind",
      "A long query fails after cleaning",
      "Two jobs write the same file group",
      "A late change replaces a newer fare",
    ]);
    for (const f of failures) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    expect(failures[2].answer).toContain(EXPERIMENTAL);
    // Under commit-time ordering a replayed loser is the later write, so the retry must compare with the source first.
    expect(failures[2].answer).not.toMatch(/unchanged input/);
    expect(failures[2].answer).toMatch(/app database.+commit-time ordering.+older fare.+before you retry/);
    expect(failures[3].answer).toContain("new table");
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("says currently experimental wherever optimistic concurrency is offered", () => {
    const blocks = mdx().split(/\n\s*\n/).filter((b) => OFFERS.test(b));
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) expect(block, block).toContain(EXPERIMENTAL);
    const jobs = arch[SLUG].nodes.map((n) => n.job).filter((j) => OFFERS.test(j));
    expect(jobs.length).toBeGreaterThan(0);
    for (const job of jobs) expect(job, job).toContain(EXPERIMENTAL);
    render(<><Failures /><FollowUps /></>);
    const answers = asked().filter((a) => OFFERS.test(a.answer));
    expect(answers.length).toBeGreaterThan(0);
    for (const a of answers) expect(a.answer, a.question).toContain(EXPERIMENTAL);
  });

  it("names the settings and conditions, and makes no safety promise", () => {
    const text = mdx();
    for (const words of [
      "`hoodie.datasource.write.table.type`",
      "`COPY_ON_WRITE`",
      "`hoodie.compact.inline.max.delta.commits`",
      "`hoodie.clean.commits.retained`",
      "`KEEP_LATEST_COMMITS`",
      "`hoodie.table.ordering.fields`",
      "`hoodie.write.record.merge.mode`",
      "`COMMIT_TIME_ORDERING`",
      "`EVENT_TIME_ORDERING`",
      "`SINGLE_WRITER`",
      "`hoodie.cleaner.policy.failed.writes`",
      "`LAZY`",
      "REQUESTED",
      "INFLIGHT",
      "COMPLETED",
      "unique within a partition",
      "might create duplicates",
      "not for production",
      "choose **Interactive**, then press **next**",
    ]) expect(text, words).toContain(words);
    expect(text).not.toMatch(/rerun.?safe|exactly.once|no data loss|never show duplicates|event.time ordering is the default/i);
    expect(text).not.toMatch(/```|scripts\/|\.py\b|as you saw|the run above/i);
    expect(text.match(/^## /gm)!.length).toBeLessThanOrEqual(7);
  });

  it("opens on the story the boards draw: two refunds to r2, 600 to 300 to 0", () => {
    const need = mdx().split('<section data-section="need">')[1].split("</section>")[0];
    expect(need).toMatch(/^## Two refunds/m);
    expect(need).toMatch(/`r2`.+600.+300.+\b0\b/);
    expect(need).not.toMatch(/three (riders|rides|refunds|changes)/i);
  });

  it("asks five practice questions that stand alone, with the sheet's answers", () => {
    const text = mdx().split('<section data-section="practice">')[1];
    expect(text.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["10:05", "10:12", "Four", "fewer than five", "at least 18", "300"]) expect(text, words).toContain(words);
  });

  it("draws both table types, and a production board where each writer of the table takes the lock", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    expect(panel()).toContain("base v3");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Merge-on-read" })));
    expect(panel()).toContain("log 2");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(10);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    expect(nodes.find((n) => n.id === "table")!.icon).toBe("hudi");
    expect(document.querySelector('img[data-icon="hudi"]')).not.toBeNull();
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("table")).toEqual(["services", "writer"]);
    expect(into("lock")).toEqual(["services", "writer"]);
    expect(into("engine")).toEqual(["table"]);
    expect(into("report")).toEqual(["engine"]);
    expect(into("monitor")).toEqual(["table"]);
  });
});
