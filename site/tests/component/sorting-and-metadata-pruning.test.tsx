// P26 page parts: what the reader sees, against values worked out by hand from the fixed input of
// content/claims/p26.md (300 rides, 6 files of 50). The printed code is compared with the module that ran.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/sorting-and-metadata-pruning";
import { Card, FilesOpened, ScaleCounts, WhichBeyond, WhichOrder } from "@/components/stages/sorting-and-metadata-pruning/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import capture from "@/generated/patterns/p26.json";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "sorting-and-metadata-pruning";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("sorting and metadata pruning", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  // W16: what a reader copies is what the run executed. Any drift from the module fails here.
  it("prints the three functions exactly as src/sdde/pruning.py holds them", () => {
    const source = read("../../../src/sdde/pruning.py");
    const printed = [...page().matchAll(/<Card step="(\w+)"/g)].map((m) => m[1]);
    expect(printed).toEqual(["write_sorted", "files_opened", "resort"]);
    for (const step of printed) {
      const { container, unmount } = render(<Card step={step} />);
      const shown = [...container.querySelectorAll("pre code > span")].map((line) => line.textContent).join("\n");
      const [imports, body] = shown.split(/\n\n(?=def )/);
      expect(imports, step).toMatch(/^(from|import) /);
      expect(body, step).toMatch(new RegExp(`^def ${step}\\(`));
      expect(source, step).toContain(`${body}\n`);
      unmount();
    }
    expect(page()).not.toContain("```");
  });

  it("opens, skips and counts files for each of the eight reads", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p26" trace={trace}>
        <StepControls playerId="p26" />
        {stage}
      </PlayerProvider>,
    );
    const open = () => [...container.querySelectorAll("[data-file][data-read]")].map((n) => Number(n.getAttribute("data-file")));
    expect(container.querySelectorAll("[data-file]")).toHaveLength(6);
    expect(open()).toEqual([]);
    const want: [number[], string][] = [
      [[1, 2], "opens 2 of 6 files, 100 rides read"],
      [[1, 2, 3, 4, 5, 6], "opens 6 of 6 files, 300 rides read"],
      [[1], "opens 1 of 6 files, 50 rides read"],
      [[1, 2, 3, 4, 5, 6], "opens 6 of 6 files, 300 rides read"],
      [[1, 2], "opens 2 of 6 files, 100 rides read"],
      [[1, 3, 5], "opens 3 of 6 files, 150 rides read"],
      [[1, 2, 3, 4, 5, 6], "opens 6 of 6 files, 300 rides read"],
      [[1], "opens 1 of 6 files, 50 rides read"],
    ];
    want.forEach(([files, count], i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(open(), `step ${i + 1}`).toEqual(files);
      expect(container.querySelector("[data-count]")!.textContent, `step ${i + 1}`).toBe(count);
      // The mechanism: each file says why, and a skipped one names a range that rules the value out.
      const why = [...container.querySelectorAll("[data-why]")].map((n) => n.textContent!);
      expect(why).toHaveLength(6);
      why.forEach((line, f) => expect(line, `step ${i + 1} file ${f + 1}`).toMatch(files.includes(f + 1) ? /^opened: / : /^skipped: /));
    });
    expect(trace.steps.map((s) => s.phase)).toEqual(["arrival", "arrival", "rider", "rider", "day_rider", "day_rider", "day_rider", "day_rider"]);
  });

  it("gives the reason from the file's own range", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p26" trace={trace}>
        <StepControls playerId="p26" />
        {stage}
      </PlayerProvider>,
    );
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const why = (file: number) => container.querySelectorAll("[data-why]")[file - 1].textContent;
    next();
    next();
    next(); // sorted by rider, r007
    expect(why(1)).toBe("opened: may hold r007");
    expect(why(2)).toBe("skipped: r007 not here");
  });

  it("tabulates files opened per filter in the three orders", () => {
    render(<FilesOpened />);
    expect(rows("Files opened, out of 6")).toEqual([
      ["arrival", "2", "6", "2"],
      ["rider", "6", "1", "1"],
      ["day, rider", "2", "3", "1"],
    ]);
  });

  it("offers four layouts and three other tools, each with its price", () => {
    render(<><WhichOrder /><WhichBeyond /></>);
    for (const [caption, count] of [["Which order for which filters", 4], ["When sorting is not the tool", 3]] as const) {
      const table = rows(caption);
      expect(table).toHaveLength(count);
      for (const row of table) expect(row[2].length).toBeGreaterThan(0);
    }
  });

  it("estimates files opened for one rider and the rewrite cost", () => {
    render(<ScaleCounts />);
    // 200,000 x 1 kB = 200 MB a day = 2 files of 100 MB; x 730 = 1,460 files, 146 GB.
    // One file a day holds a rider once sorted per day: 730. Per month: 24 files, 146 / 24 = 6.08 GB read each time.
    expect(rows("One rider's files, two years of rides").map((r) => r.slice(1))).toEqual([
      ["1,460", "nothing"],
      ["730", "200 MB, a day"],
      ["24", "6.08 GB, a month"],
      ["1", "146 GB, all"],
    ]);
    const text = document.body.textContent!;
    expect(text).toContain("Estimated, assuming");
    expect(text).toContain("1,460 files");
    expect(text).toContain("about 61 files a month");
  });

  // Numbers typed into the prose, each rebuilt from the capture.
  it("types no number into the text that the capture does not hold", () => {
    const { layouts, appends, long_prefix: long, row_groups: groups, rewrite, one_file: one, metrics_none: none } = capture;
    const text = page().replace(/`/g, "");
    for (const said of [
      `from ${appends.before[0]} file to ${appends.after[0]} of ${appends.after[1]}`,
      `opened ${long.default.opened} of 6 files, and ${long.full.opened} of 6 with full`,
      `r007 needs ${groups.arrival.r007}, ${groups.rider.r007} and ${groups.day_rider.r007} row groups`,
      `the day needs ${groups.arrival.day}, ${groups.rider.day} and ${groups.day_rider.day}`,
      `r009 straddles two files, so it opens ${layouts.rider.filters.r009.opened.length}`,
      `opened ${none.written.filters.r007.opened.length} of 6`,
    ]) expect(text).toContain(said);
    expect(one.files).toHaveLength(1);
    expect(rewrite.quiet.after.files).toBe(6);
    expect(rewrite.empty.after.rows).toBe(0);
  });

  it("says what the rewrite refuses, and that adding rows is not a safe retry", () => {
    const text = page().replace(/`/g, "").replace(/\s+/g, " ");
    expect(text).toContain("running it a second time writes the rides a second time");
    expect(text).toContain("never load the table again just before the commit");
    expect(text).toContain("It is not a promise that a rewrite of one range will go through");
    expect(text).toContain("came back after being deleted");
    expect(text).not.toMatch(/safe to (retry|rerun|run again)[^.]*write_sorted|write_sorted[^.]*safe to (retry|rerun|run again)/i);
    // TX-1: the repair is worded as our plan, never as something tried.
    expect(text).toContain("Our plan to get the ride back");
    expect(text).not.toMatch(/(tested|verified|proven) (repair|fix)/i);
  });

  it("repairs a lost ride only with the writers paused, snapshot kept or not", () => {
    const text = page().replace(/`/g, "").replace(/\s+/g, " ");
    expect(text).toContain("pause every other job that writes this table");
    expect(text).toContain("If the old snapshot has expired, keep the writers paused and compare the table as it is now with the source");
    expect(text).not.toContain("reload those rides from the source");
    expect(text).toContain("Set full, or a longer truncate(n)");
    expect(text).toContain("sort in the write job or rewrite");
  });

  // A rider whose rows straddle two files makes those two ranges overlap, so the premise must not rule that out.
  it("asks a practice question its own answer does not contradict, in words without filler", () => {
    const question = page().match(/<Reveal question="2\.[^"]*">[\s\S]*?<\/Reveal>/)![0];
    expect(question).toContain("8 files of equal size");
    expect(question).toContain("straddle a boundary");
    expect(question).not.toMatch(/not overlap/);
    expect(page()).not.toMatch(/\b(real|quiet|quietly)\b/i);
  });

  it("opens on the two boards and the production board", () => {
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Wide or narrow", "How a file is skipped", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the sheet's board table", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(topic.nodes).toHaveLength(9);
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(into("api")).toEqual(["rider"]);
    expect(into("db")).toEqual(["api"]);
    expect(into("load")).toEqual(["db"]);
    expect(into("lake")).toEqual(["load", "resort"]);
    expect(into("engine")).toEqual(["lake"]);
    expect(into("support")).toEqual(["engine"]);
    expect(into("check")).toEqual(["lake"]);
  });
});
