import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Comparison } from "@/components/stages/source-target-reconciliation/compare";
import parts from "@/components/stages/source-target-reconciliation";
import { parseCards } from "@/lib/sources/schema";
import { walkId, walkthrough, type Moment } from "@/components/stages/source-target-reconciliation/steps";
import loads from "@/generated/traces/question-loads.json";
import naive from "@/generated/traces/question-naive.json";
import { scan } from "@/player/reduce";
import type { Trace } from "@/player/types";
import results from "../../../data/source-target-reconciliation/derived/reconciliation.json";

afterEach(cleanup);
vi.mock("server-only", () => ({}));
vi.mock("next/font/google", () => ({ IBM_Plex_Mono: () => ({ className: "plex" }) }));

const moments = results.moments as unknown as Moment[];
const walk = (compared = moments) => walkthrough(loads as unknown as Trace, naive as unknown as Trace, compared);
const at = (id: string) => moments.find((m) => walkId(m) === id)!;
const row = (name: string) =>
  within(screen.getByRole("row", { name: new RegExp(`^${name}`) }))
    .getAllByRole("cell")
    .map((cell) => cell.textContent);

describe("reconciliation walkthrough", () => {
  it("steps the six compared moments, the naive rerun beside the idempotent one", () => {
    expect(walk().steps.map((s) => s.id)).toEqual([
      "load-0001",
      "load-0002",
      "load-0003-run1-commit",
      "load-0003-run2",
      "naive-load-0003-run2",
      "backfill-commit",
    ]);
    expect(walk().steps.map((s) => s.index)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  // By hand: the naive table has 180 rows for 160 orders, so the count, sum and row diff fail.
  it("captions each step with the check result, not the load", () => {
    const caption = (id: string) => walk().steps.find((s) => s.id === id)!.caption;
    expect(caption("load-0001")).toBe("155 rows in the source, 155 in the target. Every check passes.");
    expect(caption("naive-load-0003-run2")).toBe(
      "160 rows in the source, 180 in the target. Fails: row count, sum of amount, row diff.",
    );
  });

  // The player replays every diff, so a cut trace that keeps them breaks the page.
  it("can be replayed by the player", () => {
    expect(() => scan(walk())).not.toThrow();
  });

  it("throws on a comparison whose step is not in the trace", () => {
    expect(() => walk([{ ...moments[0], step: "load-one" }])).toThrow(/load-one/);
  });

  // By hand from data/orders/DEFECTS.md DQ-4: the backfill leaves six day-one orders out of 160.
  it("fails the backfill, names the lost orders and says they are expected", () => {
    render(<Comparison moment={at("backfill-commit")} />);
    expect(row("row count")).toEqual(["row count", "160", "154", "fail"]);
    expect(row("sum of amount")).toEqual(["sum of amount", "28230.95", "27330.18", "fail"]);
    expect(row("key diff")).toEqual(["key diff", "6", "0", "fail"]);
    expect(document.body.textContent).toContain("ord_4830, ord_4851, ord_4872, ord_4893, ord_4914, ord_4935");
    expect(document.body.textContent).toContain("Expected: excluded by the corrected rule.");
  });

  it("passes every check after the first load, with nothing called expected", () => {
    render(<Comparison moment={at("load-0001")} />);
    expect(screen.getAllByRole("row").slice(1).map((r) => r.lastElementChild?.textContent)).toEqual(["pass", "pass", "pass", "pass", "pass"]);
    expect(document.body.textContent).not.toContain("Expected:");
  });

  // The walkthrough's own empty line already says no load has run.
  it("draws the checks as skipped before the first step, without repeating that no load ran", () => {
    const { container } = render(<Comparison moment={undefined} />);
    expect(screen.getAllByRole("row").slice(1).map((r) => r.lastElementChild?.textContent)).toEqual(Array(5).fill("skipped"));
    expect(container.textContent).not.toContain("No load");
  });
});

describe("reconciliation page parts", () => {
  it("names the derived script and command in How this was made", () => {
    expect(parts().derived).toEqual({ script: "scripts/reconcile_orders.py", command: "uv run python scripts/reconcile_orders.py" });
  });

  it("loads a card that carries the short field of check_cards.py", () => {
    const card = { id: "a--b", tool: "a", claim: "c", url: "https://x.y", version: "1", fetched: "2026-11-26", quote: "q", answers: [] };
    expect(() => parseCards([{ ...card, short: true }])).not.toThrow();
  });
});

