// P20 page parts: what the reader sees, against values worked out by hand from content/claims/p20.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/concurrency-limits";
import { AfterFix, Backfill, DayLoad, Hourly, KeyRuns, PracticeAnswer } from "@/components/stages/concurrency-limits/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "concurrency-limits";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

/** Each body row of the named table as its cells' text. */
function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}
const body = () => document.body.textContent!;
// The MDX as one line, so a claim is found however it is wrapped.
const text = () => readFileSync(join(process.cwd(), "src/content/concepts/concurrency-limits.mdx"), "utf8").replace(/\s+/g, " ");

function stage() {
  const { trace, stage: drawing } = parts();
  const { container } = render(
    <PlayerProvider id="p20" trace={trace}>
      <StepControls playerId="p20" />
      {drawing}
    </PlayerProvider>,
  );
  return {
    running: () => container.querySelectorAll('[data-slot="running"]').length,
    wanted: () => container.querySelector("[data-connections]")!.getAttribute("data-connections"),
    result: () => [...container.querySelectorAll("[data-result]")].map((n) => n.textContent),
    next: () => fireEvent.click(screen.getByRole("button", { name: "next" })),
    choose: (name: string) => fireEvent.click(screen.getByRole("radio", { name })),
  };
}

describe("one runner or many", () => {
  it("is registered as a concept page with at most 10 deep-dive links", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
    expect(DEEP_DIVE[SLUG].length).toBeGreaterThan(0);
    expect(DEEP_DIVE[SLUG].length).toBeLessThanOrEqual(10);
  });

  it("walks 16 runners past the connection budget, then 4 that fit", () => {
    const s = stage();
    expect([s.running(), s.wanted()]).toEqual([0, "0"]);
    s.next();
    expect([s.running(), s.wanted()]).toEqual([16, "0"]);
    s.next();
    // 16 x 8 = 128, over the server's 100.
    expect(s.wanted()).toBe("128");
    s.next();
    expect(s.result()).toEqual(["90 days: 72 min on paper", "128 is over the server's 100"]);
    s.choose("4 runners");
    expect([s.running(), s.wanted()]).toEqual([4, "32"]);
    expect(s.result()).toEqual(["90 days: 276 min", "fits the pool and an 8 hour night"]);
    s.choose("1 runner");
    expect([s.running(), s.wanted()]).toEqual([1, "8"]);
    expect(s.result()).toEqual(["90 days: 1,080 min", "too slow for an 8 hour night"]);
  });

  it("shows the balance guard answering each run", () => {
    render(<><KeyRuns /><AfterFix /></>);
    // From 10: d1 -2 = 8. d2 +4, d3 -1, d4 +2 = 13. With d1 at -1 the rebuild ends at 14.
    expect(rows("Five moments for s1")).toEqual([
      ["d1", "applied", "8"],
      ["d1 again", "duplicate", "8"],
      ["d4, runner B waits", "duplicate", "13"],
      ["d1, file changed", "conflict, held", "13"],
      ["rebuild from d1", "rebuilt", "14"],
    ]);
    expect(rows("A crash, then a code fix").map((r) => r.slice(1))).toEqual([
      ["nothing saved", "14"],
      ["applied", "15"],
      ["rebuild first", "15"],
      ["rebuilt", "15"],
      ["stale", "15"],
    ]);
    expect(body()).toContain("a d6 run with code 2 is applied: s1 has 18 bikes");
  });

  it("shows the day guard's versions for one ride day", () => {
    render(<DayLoad />);
    expect(rows("One ride day, five attempts").map((r) => r.slice(1))).toEqual([
      ["5", "applied", "5"],
      ["5", "duplicate", "5"],
      ["6", "applied", "6"],
      ["5", "stale", "6"],
      ["7", "conflict, held", "6"],
    ]);
  });

  it("sizes the backfill and the hourly job", () => {
    render(<><Backfill /><Hourly /></>);
    expect(rows("90 days, 12 minutes each")).toEqual([
      ["1 at once", "8", "1,080 min"],
      ["4 at once", "32", "276 min"],
      ["16 at once", "128", "72 min"],
    ]);
    expect(rows("Catching up in bigger runs")).toEqual([
      ["1 hour", "70 min", "60 min"],
      ["2 hours", "120 min", "120 min"],
      ["3 hours", "170 min", "180 min"],
    ]);
    expect(body()).toContain("Estimated, assuming");
  });

  it("works the two arithmetic practice answers", () => {
    render(<PracticeAnswer only={1} />);
    expect(body()).toContain("4 runs at once");
    expect(body()).toContain("75 minutes");
    expect(body()).toContain("300 minutes");
    cleanup();
    render(<PracticeAnswer only={2} />);
    expect(body()).toContain("3 × 6 + 6 = 24");
    expect(body()).toContain("100 minutes");
  });

  it("says what a rerun before the first wrong day answers after the repair", () => {
    expect(text()).toContain("held as a conflict");
    expect(text()).toContain("no input hash stored");
    expect(text()).toContain("run the rebuild from day 1");
  });

  it("says who removes a crashed attempt's staging and how a live one is stopped", () => {
    expect(text()).toContain("cleanup task");
    expect(text()).toContain("marks it closed and deletes its staging rows");
    expect(text()).toContain("publishes only if its own row still says open");
  });

  it("keeps each shadow rebuild check in practice 4", () => {
    for (const check of ["not newer than 2", "balance of the day before", "input hash", "days applied meanwhile"]) expect(text(), check).toContain(check);
  });

  it("draws the four choices and the application parts", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Separate days", "Needs yesterday", "Shared limit", "Shared table", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const part of ["Export job", "Input files", "Airflow", "Day load task", "Balance task", "Ride tables", "Balance tables", "Report API", "Operations web app", "Monitoring job"]) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${part},`) }).length, part).toBeGreaterThan(0);
    }
  });

  it("gives every store its writer and every reader its input on the production board", () => {
    const { edges, tiers } = arch[SLUG];
    const into = (id: string) => edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(tiers!.length).toBeGreaterThan(0);
    expect(into("files")).toEqual(["exports"]);
    expect(into("rides")).toEqual(["dayload"]);
    expect(into("balances")).toEqual(["balance"]);
    expect(into("dayload")).toEqual(["airflow", "files", "rides"]);
    expect(into("balance")).toEqual(["airflow", "balances", "files"]);
    expect(into("monitor")).toEqual(["balances", "files"]);
  });
});
