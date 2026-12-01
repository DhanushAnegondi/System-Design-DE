// B1 page parts: what the reader sees, against values worked out by hand from content/claims/b1.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/postgres-mvcc";
import { Failures, FollowUps, IdTime, TwoWriters, VacuumTime } from "@/components/stages/postgres-mvcc/data";
import { vacuumThreshold } from "@/components/stages/postgres-mvcc/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "postgres-mvcc";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), "src/content/concepts/postgres-mvcc.mdx"), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));

describe("postgres mvcc", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("steps the row versions and what each report's next read returns", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="b1" trace={trace}>
        <StepControls playerId="b1" />
        {stage}
      </PlayerProvider>,
    );
    const now = () => [
      [...container.querySelectorAll("[data-version]")].map((v) => v.getAttribute("data-version")).join(" / "),
      container.querySelector("[data-rc]")!.textContent,
      container.querySelector("[data-rr]")!.textContent,
    ];
    const seen = [now()];
    for (let i = 0; i < 5; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      seen.push(now());
    }
    // credit,xmin,xmax per version.
    expect(seen).toEqual([
      ["100,90,0", "not read yet", "not read yet"],
      ["100,90,0", "100", "100"],
      ["100,90,105 / 130,105,0", "100", "100"],
      ["100,90,105 / 130,105,0", "130", "100"],
      ["100,90,105 / 130,105,0", "130", "100"],
      ["130,105,0", "130", "130"],
    ]);
    expect(body()).toMatch(/simulated/);
    expect(trace.steps.map((s) => s.title)[3]).toBe("Same report, same row: 130 or 100");
    // Step 5 reads are new ones, not the finished report.
    expect(body()).toContain("new query");
    expect(body()).toContain("new transaction");
  });

  it("shows where five ways of writing leave rider r7, and when to pick each", () => {
    render(<TwoWriters />);
    const rows = [...screen.getByRole("list", { name: "Refund adds 30, charge takes 20, start 100" }).querySelectorAll("li")];
    expect(rows.map((li) => [li.querySelector("[data-method]")!.textContent, li.querySelector("[data-final]")!.textContent])).toEqual([
      ["Read, compute in code, write back", "80: the refund is lost"],
      ["Let the update do the arithmetic", "110"],
      ["Lock when you read (FOR UPDATE)", "110"],
      ["Repeatable Read and retry", "110 after retry"],
      ["Version number", "110 after retry"],
    ]);
    for (const li of rows.slice(1)) expect(li.textContent).toMatch(/Pick it when/);
    expect(rows[2].textContent).toContain("Both writers lock before they read");
    expect(body()).toMatch(/simulated/);
  });

  it("computes the vacuum threshold and ID times from the stated assumptions", () => {
    expect(vacuumThreshold(1_000_000)).toBe(200_050);
    expect(vacuumThreshold(10_000_000)).toBe(2_000_050);
    expect(vacuumThreshold(10_000_000, 0.01)).toBe(100_050);
    // 50 + 0.2 x 1e9 = 200,000,050, so the PostgreSQL 19 cap of 100,000,000 applies.
    expect(vacuumThreshold(1_000_000_000)).toBe(100_000_000);
    render(<><VacuumTime /><IdTime /></>);
    for (const words of [
      "Estimated, assuming 10,000,000 rows and 1,000 updates a second",
      "2,000,050",
      "about 33 minutes",
      "100,050",
      "about 100 seconds",
      "200,000,050",
      "the cap of 100,000,000",
      "PostgreSQL 19",
      "1,000 transaction IDs a second",
      "about 2.3 days",
      "about 23 days",
    ]) expect(body(), words).toContain(words);
  });

  it("lists four breakages with notice and repair, and five follow-ups with both answers", () => {
    render(<Failures />);
    const failures = asked();
    expect(failures.map((f) => f.question)).toEqual(["A change is overwritten", "A session sits open in a transaction", "Serialization errors reach users", "Transaction IDs near the limit"]);
    for (const f of failures) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    expect(failures[0].answer).toContain("sum of their ledger rows");
    expect(failures[3].answer).toContain("no live consumer needs it");
    expect(failures[3].answer).toContain("not VACUUM FULL");
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
  });

  it("states the settings, versions and conditions, and prints no SQL", () => {
    const text = mdx();
    for (const words of [
      "multiversion concurrency control",
      "Read Committed is the default",
      "simplified",
      "PostgreSQL 19",
      "`idle_in_transaction_session_timeout`",
      "off by default",
      "`autovacuum_freeze_max_age`",
      "200 million",
      "`40001`",
      "`40P01`",
      "`n_dead_tup`",
      "could not serialize access due to concurrent update",
      "`VACUUM FULL`",
      "`TRUNCATE`",
      // Retrying safely.
      "unique refund id",
      "one transaction",
      "compare the stored rider and amount",
      "roll back before you read",
      // A deleted row, and a lock only one writer takes.
      "ignores a deleted row",
      "every writer that computes from an earlier read",
      "checks again on the new version",
    ]) expect(text, words).toContain(words);
    expect(text).not.toMatch(/```|\bSELECT [a-z*]|\bUPDATE \w+ SET\b|scripts\/|\.py\b|as you saw|the run above/);
    expect(text.match(/^## /gm)).toHaveLength(7);
    // The dead-row count is an estimate: no trend is promised on demand, and no filler word.
    expect(text).toContain("neither happens on demand");
    expect(text).not.toMatch(/Expect it to rise|\breal\b|\bquiet(ly)?\b/i);
  });

  it("gives five self-contained practice questions, each with its worked answer", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of ["it gets 130", "it gets 100", "no row is updated", "Yes, both can commit", "200,050", "add 30 twice"]) expect(practice, words).toContain(words);
  });

  it("draws the two versions and a ten-part production board with the refund hand-off", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Refund job", "credit 130", "credit 100", "Finance report"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(10);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    expect(edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(
      ["api>db", "api>refunds", "app>api", "db>monitor", "db>report", "finapi>finweb", "monitor>alert", "refunds>db", "report>store", "store>finapi"],
    );
    // The refund request is handed on to the job, and the hand-off is named.
    expect(edges.find((e) => e.to === "refunds")?.label).toBe("refund");
    expect(nodes.find((n) => n.id === "db")!.job).toMatch(/[Aa]utovacuum/);
    // Short enough that the line under the board stays one or two lines.
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
  });
});
