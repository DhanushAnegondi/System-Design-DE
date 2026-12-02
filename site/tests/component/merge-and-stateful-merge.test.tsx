// P08 page parts: what the reader sees, against values worked out by hand from the claim sheet.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/merge-and-stateful-merge";
import { Crashes, Dedupe, Deletes, Estimate, PracticeAnswer, PracticeRows, Recovery, Resend, Statement } from "@/components/stages/merge-and-stateful-merge/data";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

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

describe("merge and stateful merge", () => {
  it("is registered as a pattern concept page", () => {
    expect(pages.find((p) => p.slug === "merge-and-stateful-merge")?.kind).toBe("concept");
  });

  it("steps the bad run, the two reruns that cannot fix it, undo and reapply", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p08" trace={trace}>
        <StepControls playerId="p08" />
        {stage}
      </PlayerProvider>,
    );
    const at = () => [
      [...container.querySelectorAll("[data-row]")].map((g) => g.textContent),
      container.querySelector("[data-said]")?.textContent ?? "",
    ];
    const seen = [at()];
    for (let i = 0; i < 5; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      seen.push(at());
    }
    const start = ["S1 milkqty 12, v3", "S3 milkqty 5, v2"];
    // 3 cases and 2 cases written as if they were 3 and 2 bottles.
    const bad = ["S1 milkqty 3, v4", "S3 milkqty 2, v3"];
    expect(seen).toEqual([
      [start, ""],
      [bad, "applied, applied"],
      [bad, "stored outcomes, nothing written"],
      [bad, "conflict, conflict"],
      [start, "undone: good-2, bad-1-new, bad-1"],
      // 2 cases of 12 are 24; the later good run set S1 milk to 5.
      [["S1 milkqty 5, v5", "S3 milkqty 24, v3"], "reapplied in the first order"],
    ]);
  });

  it("shows the MERGE statement without its comments", () => {
    render(<Statement />);
    const text = document.body.textContent!;
    expect(text).toContain("WHEN MATCHED AND s.source_version > t.source_version THEN");
    expect(text).toContain("WHEN NOT MATCHED THEN");
    expect(text).not.toContain("--");
  });

  it("shows the dedupe outcomes by input and the two-candidate error", () => {
    render(<Dedupe />);
    expect(rows("Four inputs for one store and product")).toEqual([
      ["1", "superseded_in_batch"], ["2", "applied"], ["3", "duplicate_in_batch"], ["4", "superseded_in_batch"],
    ]);
    expect(document.body.textContent).toContain("21000");
    expect(document.body.textContent).toContain("batch_rejected");
  });

  it("shows that a removed row lets the late upsert back in and a marked row does not", () => {
    render(<Deletes />);
    expect(rows("A delete at version 3, then an upsert at version 2")).toEqual([
      ["row marked deleted", "stale", "empty, v3, deleted"],
      ["row removed", "applied", "8, v2"],
    ]);
  });

  it("shows resend, crash and lost reply", () => {
    render(<><Resend /><Crashes /></>);
    expect(rows("The same batch ID again")).toEqual([
      ["same input", "stored", "the earlier outcomes"],
      ["other input", "batch_rejected", "nothing"],
    ]);
    expect(rows("A run cut before and after its commit")).toEqual([
      ["before commit", "0 runs, old rows", "applied_run"],
      ["after commit", "1 run", "stored"],
    ]);
  });

  it("shows the bad unit run and the order that repairs it", () => {
    render(<Recovery />);
    expect(rows("The bad run, in bottles")).toEqual([
      ["S1 milk", "3 case", "3", "36"],
      ["S3 milk", "2 case", "2", "24"],
    ]);
    expect(rows("Reapplied in the first order")).toEqual([
      ["bad-1", "applied, applied"],
      ["bad-1-new", "duplicate, duplicate"],
      ["good-2", "applied, applied"],
    ]);
  });

  it("computes the before-image growth from its stated inputs", () => {
    render(<Estimate />);
    expect((200 * 3_000).toLocaleString("en-US")).toBe("600,000");
    expect((50_000 * 24 * 7).toLocaleString("en-US")).toBe("8,400,000");
    const text = document.body.textContent!;
    expect(text).toContain("600,000");
    expect(text).toContain("8,400,000");
    expect(text).toMatch(/Estimated/);
  });

  it("supplies every practice value, and the worked table by key", () => {
    render(<PracticeRows />);
    expect(rows("Stock before: store, product, quantity, version")).toEqual([
      ["S1", "milk", "12", "3"], ["S1", "eggs", "30", "5"], ["S2", "milk", "8", "2"], ["S2", "bread", "4", "7"], ["S3", "milk", "5", "2"],
    ]);
    expect([...rows("Run 1, inputs 1 to 4"), ...rows("Run 1, inputs 5 to 7")]).toEqual([
      ["1", "S1 milk", "upsert 9", "4"], ["2", "S1 eggs", "upsert 30", "5"], ["3", "S2 bread", "upsert 6", "6"], ["4", "S3 milk", "upsert 7", "2"],
      ["5", "S2 milk", "delete", "3"], ["6", "S2 juice", "upsert 15", "1"], ["7", "S1 yogurt", "delete", "2"],
    ]);
    expect(rows("Run 2 inputs")).toEqual([["1", "S2 milk", "upsert 10", "2"], ["2", "S1 milk", "upsert 11", "5"]]);
    cleanup();
    render(<PracticeAnswer />);
    expect(rows("Run 1 outcomes")).toEqual([["applied", "1, 5, 6, 7"], ["duplicate", "2"], ["stale", "3"], ["conflict", "4"]]);
    expect(rows("Live rows after run 1")).toEqual([
      ["S1", "eggs", "30", "5"], ["S1", "milk", "9", "4"], ["S2", "bread", "4", "7"], ["S2", "juice", "15", "1"], ["S3", "milk", "5", "2"],
    ]);
    expect(rows("Rows marked deleted after run 1")).toEqual([["S1", "yogurt", "empty", "2"], ["S2", "milk", "empty", "3"]]);
    // 30 + 9 + 4 + 15 + 5 = 63, and 65 once S1 milk becomes 11.
    expect(document.body.textContent).toContain("63");
    expect(document.body.textContent).toContain("65");
  });

  it("sends the reader to dimension history for history kept in a dimension", () => {
    const mdx = readFileSync(join(process.cwd(), "src/content/concepts/merge-and-stateful-merge.mdx"), "utf8");
    expect(mdx).toContain("[dimension history](/concepts/dimension-history/) for history kept in a dimension");
  });

  it("draws the delete board and names a job on every production load", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    expect(panel()).toContain("conflict");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Late upsert" })));
    expect(panel()).toContain("stale");
    expect(panel()).toContain("8, v2");
    // Marking and removing are alternative designs, not a sequence.
    expect(document.querySelectorAll(".sd-board-wide [data-thread]")).toHaveLength(1);
    expect(screen.queryByRole("img", { name: "Or" })).toBeNull();
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Undo a run" })));
    expect(panel()).toContain("good-2, bad-1-new, bad-1");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    expect(panel()).not.toContain("Not captured");
    for (const job of ["Feed collector", "Landing job", "PostgreSQL apply", "PostgreSQL undo", "Delta merge", "RESTORE job"]) {
      expect(screen.getAllByRole("button", { name: new RegExp(`^${job}`) }).length, job).toBeGreaterThan(0);
    }
  });
});
