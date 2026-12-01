// P07 page parts: what the reader sees, against values worked out by hand from the claim sheet's six rows.
// Before: 07-01 A24 B24, 07-02 A24 B20 C24, 07-03 A24 = 140. Corrected 07-02: A24 B24.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/overwrite-partition-or-table";
import { AppendTwice, Delta, Estimate, Failures, FilterTwice, Guard, Loader, Mixed, PracticeAnswer, PracticeRows, Swap } from "@/components/stages/overwrite-partition-or-table/data";
import { ScopePicker } from "@/components/stages/overwrite-partition-or-table/picker";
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

const pick = (name: string) => act(() => void fireEvent.click(screen.getByRole("radio", { name })));

describe("overwrite a partition or a table", () => {
  it("is registered as a pattern concept page", () => {
    expect(pages.find((p) => p.slug === "overwrite-partition-or-table")?.kind).toBe("concept");
  });

  it("shows before and after rows per day for each scope and input", () => {
    render(<ScopePicker />);
    const before = [["07-01", "A:24, B:24", "2"], ["07-02", "A:24, B:20, C:24", "3"], ["07-03", "A:24", "1"]];
    const replaced = [["07-01", "A:24, B:24", "2"], ["07-02", "A:24, B:24", "2"], ["07-03", "A:24", "1"]];
    const said = () => screen.getByRole("status").textContent;
    expect(rows("Before the write")).toEqual(before);
    expect(rows("After the write")).toEqual(replaced);
    expect(said()).toContain("5 rows, 120 readings");
    pick("Dynamic");
    expect(rows("After the write")).toEqual(replaced);
    pick("Whole table");
    expect(rows("After the write")).toEqual([["07-02", "A:24, B:24", "2"]]);
    expect(said()).toContain("2 rows, 48 readings");
    pick("Empty 07-03");
    // The empty input starts from the corrected table, and has no whole-table case.
    expect(screen.queryByRole("radio", { name: "Whole table" })).toBeNull();
    expect(rows("Before the write")).toEqual(replaced);
    pick("Dynamic");
    expect(rows("After the write")).toEqual(replaced);
    expect(said()).toContain("5 rows, 120 readings");
    for (const scope of ["Filter", "Delete"]) {
      pick(scope);
      expect(rows("After the write")).toEqual(replaced.slice(0, 2));
      expect(said()).toContain("4 rows, 96 readings");
    }
  });

  it("steps the pointer swap: the reader keeps the old rows until the commit, then repeats change nothing", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p07" trace={trace}>
        <StepControls playerId="p07" />
        {stage}
      </PlayerProvider>,
    );
    const at = () => [
      container.querySelector("[data-pointer]")!.getAttribute("data-pointer"),
      container.querySelector("[data-reader]")!.textContent,
      container.querySelector("[data-said]")?.textContent ?? "",
    ];
    const seen = [at()];
    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      seen.push(at());
    }
    const old = "a reader sees 6 rows, 140 readings";
    const now = "a reader sees 5 rows, 120 readings";
    expect(seen).toEqual([
      ["old", old, ""],
      ["old", old, "new files written, not committed"],
      ["new", now, "1 pointer update: delete, append"],
      ["new", now, "same input: unchanged, nothing added"],
      ["new", now, "older input: refused, nothing added"],
    ]);
  });

  it("shows the duplicates of an append and the same rows from two overwrites", () => {
    render(<><AppendTwice /><FilterTwice /><Mixed /></>);
    expect(rows("One day after the same input was appended twice")).toEqual([
      ["07-02", "A", "24"], ["07-02", "A", "24"], ["07-02", "B", "24"], ["07-02", "B", "24"],
    ]);
    expect(rows("The same input overwritten twice")).toEqual([
      ["first", "A:24, B:24", "00000-0-6c0b8ba4", "append"],
      ["second", "A:24, B:24", "00000-0-17b98e80", "append, delete, append"],
    ]);
    // The unguarded input added a third 07-01 row outside the replaced day.
    expect(rows("A 07-01 row inside the 07-02 input, with no guard")[0]).toEqual(["07-01", "A:24, A:99, B:24", "3"]);
  });

  it("shows what a reader saw on each side of the commit", () => {
    render(<Swap />);
    expect(rows("A second reader, before and after the commit")).toEqual([
      ["just before", "00001-92e138a9", "6", "140"],
      ["after", "00002-8e317f09", "5", "120"],
    ]);
  });

  it("shows each guard case, the loader code and the failure runs", () => {
    render(<><Guard /><Loader /><Failures /><Delta /></>);
    expect(rows("What happened to day 07-02")).toEqual([
      ["older input, no guard", "written", "A:24, B:20, C:24"],
      ["older input, guard on", "refused_stale", "A:24, B:24"],
      ["same revision, same rows", "unchanged", "A:24, B:24"],
      ["same revision, other rows", "refused_conflict", "A:24, B:24"],
      ["day emptied, then older input", "written", "A:24, B:20, C:24"],
    ]);
    const text = document.body.textContent!;
    expect(text).toContain("def load_day(");
    expect(text).toContain("refused_mixed_day");
    expect(rows("A reply lost after the commit, then the same call again")).toEqual([
      ["2 rows", "unchanged", "none", "no"],
      ["empty", "written", "append", "no"],
    ]);
    expect(text).toContain("1 new data file");
    expect(text).toContain("1 rows failed validation check");
  });

  it("computes the day of raw readings from its stated inputs", () => {
    render(<Estimate />);
    const day = (10_000 * 24 * 60).toLocaleString("en-US");
    expect(day).toBe("14,400,000");
    const text = document.body.textContent!;
    expect(text).toContain("14,400,000 readings");
    expect(text).toContain("288 MB");
    expect(text).toContain("432,000,000");
    expect(text).toMatch(/Estimated/);
  });

  it("supplies the practice rows and input, and the answer's counts", () => {
    render(<PracticeRows />);
    expect(rows("Table before: 6 rows")).toEqual([["07-01", "A:24, B:24", "2"], ["07-02", "A:24, B:20, C:24", "3"], ["07-03", "A:24", "1"]]);
    expect(rows("Corrected input for 07-02")).toEqual([["07-02", "A:24, B:24", "2"]]);
    cleanup();
    render(<PracticeAnswer />);
    expect(rows("Result of each choice")).toEqual([
      ["(a) append", "8", "188"],
      ["(b) filter day = 07-02", "5", "120"],
      ["(c) dynamic", "5", "120"],
      ["(d) no filter", "2", "48"],
    ]);
  });

  it("draws the guard board and names a job on every production load", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    expect(panel()).toContain("A 24 twice, B 24 twice");
    // append and overwrite are alternatives: only the job leads anywhere.
    expect(document.querySelectorAll(".sd-board-wide [data-thread]")).toHaveLength(1);
    expect(screen.queryByRole("img", { name: "Compare" })).toBeNull();
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "During the swap" })));
    expect(panel()).toContain("6 rows, 140");
    expect(panel()).toContain("5 rows, 120");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "Older input" })));
    expect(panel()).toContain("refused_stale");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    expect(panel()).not.toContain("Not captured");
    for (const job of ["Sensor collector", "Landing writer", "Extract job", "Summary job"]) expect(screen.getAllByRole("button", { name: new RegExp(`^${job}`) }).length).toBeGreaterThan(0);
  });
});
