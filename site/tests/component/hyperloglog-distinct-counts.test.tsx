// P32 page parts: what the reader sees, against values worked by hand from the run (content/claims/p32.md):
// Lisbon, Monday 34 opens from 14 riders and Tuesday 25 opens from 12, 7 of them on both days, in 16 registers;
// then a week in PT, ES and FR at 16,384 registers. The printed SQL and Python are compared with the files the
// run used.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/hyperloglog-distinct-counts";
import { Card, Daily, Engines, HllCode, Overlaps, Sizing, Week } from "@/components/stages/hyperloglog-distinct-counts/data";
import { ALPHA, STEPS } from "@/components/stages/hyperloglog-distinct-counts/scenes";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import curriculum from "@/generated/curriculum.json";
import { stripSqlComments } from "@/lib/sql";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "hyperloglog-distinct-counts";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const plain = () => page().replace(/`/g, "").replace(/\*\*/g, "");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("HyperLogLog distinct counts", () => {
  it("is registered as a concept page in the patterns track", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect(entry.kind).toBe("concept");
    expect(curriculum.topics.find((t) => t.slug === SLUG)?.track).toBe("patterns");
  });

  // W16: what a reader copies is what the run executed. Any drift between the page and the file fails here.
  it("prints every SQL card exactly as the run's file holds it, less comments", () => {
    const [, ...split] = read("../../../sql/patterns/p32/cards.sql").split(/^-- step: (\w+)\n/m);
    const file = new Map<string, string>();
    for (let i = 0; i < split.length; i += 2) file.set(split[i], split[i + 1].trimEnd());
    const printed = [...page().matchAll(/<Card step="(\w+)"/g)].map((m) => m[1]);
    expect(printed).toEqual(["schema", "engine_daily", "summed_days", "engine_week", "merge_week"]);
    expect([...file.keys()]).toEqual(printed);
    for (const step of printed) {
      const { container, unmount } = render(<Card step={step} />);
      const shown = [...container.querySelectorAll("pre code > span")].map((line) => line.textContent).join("\n");
      expect(shown, step).toBe(stripSqlComments(file.get(step)!));
      unmount();
    }
    expect(page()).not.toContain("```");
  });

  it("prints the Python functions as the run's module holds them", () => {
    const source = read("../../../src/sdde/hll.py");
    const want = source.split("# code: start\n")[1].split("# code: end")[0].trimEnd();
    const { container } = render(<HllCode />);
    const shown = [...container.querySelectorAll("pre code > span")].map((line) => line.textContent).join("\n");
    expect(shown).toBe(want);
    for (const name of ["def hash64", "def place", "def alpha", "def estimate", "def merge"]) expect(shown).toContain(name);
  });

  it("cites only cards in its registry entry, and lists at most 10 of them in Deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(15);
    for (const id of used) expect(entry.cards, id).toContain(id);
    const dive = DEEP_DIVE[SLUG];
    expect(dive.length).toBeGreaterThan(0);
    expect(dive.length).toBeLessThanOrEqual(10);
    for (const [card] of dive) expect(entry.cards, card).toContain(card);
  });

  it("walks the two days through hash, estimate, merge and intersect", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="p32" trace={trace}>
        <StepControls playerId="p32" />
        {stage}
      </PlayerProvider>,
    );
    const strip = (label: string) => [...container.querySelectorAll(`[data-strip="${label}"] [data-register]`)].map((g) => g.getAttribute("data-register"));
    const at = (name: string) => [...container.querySelectorAll(`[data-${name}]`)].map((e) => e.textContent);
    const empty = Array(16).fill("");
    const regs = (values: Record<number, number>) => Array.from({ length: 16 }, (_, i) => String(values[i] ?? 0));
    expect(strip("Monday")).toEqual(regs({}));
    expect(strip("Tuesday")).toEqual(empty);

    // [change line or sum lines, Monday, Tuesday, merged, estimates shown]
    const MON = [1, 1, 3, 1, 1, 0, 2, 0, 0, 1, 0, 3, 0, 1, 2, 2].map(String);
    const TUE = [3, 2, 3, 1, 1, 2, 2, 0, 0, 0, 0, 0, 0, 1, 2, 0].map(String);
    const BOTH = [3, 2, 3, 1, 1, 2, 2, 0, 0, 1, 0, 3, 0, 1, 2, 2].map(String);
    const want: [string[], string[], string[], string[], string[]][] = [
      [["register 1, rank 1; register 1: 0 → 1"], regs({ 1: 1 }), empty, empty, []],
      [["register 6, rank 2; register 6: 0 → 2"], regs({ 1: 1, 11: 1, 6: 2 }), empty, empty, []],
      [["register 11, rank 1; register 11 stays 1"], regs({ 1: 1, 11: 1, 6: 2, 14: 2 }), empty, empty, []],
      [["register 11, rank 3; register 11: 1 → 3"], regs({ 0: 1, 1: 1, 4: 1, 6: 2, 11: 3, 14: 2 }), empty, empty, []],
      // Sum of 2^-M: 5 + 3 + 0.75 + 0.25 = 9; 0.673 x 256 / 9 = 19.1; 16 ln(16/5) = 18.6.
      [["0.673 × 16² ÷ 9.00 = 19.1, at most 40", "5 empty: 16 × ln(16 ÷ 5) = 18.6"], MON, empty, empty, ["≈ 19, exact 14"]],
      // 7 + 1.5 + 1 + 0.25 = 9.75; 172.288 / 9.75 = 17.7; 16 ln(16/7) = 13.2.
      [["0.673 × 16² ÷ 9.75 = 17.7, at most 40", "7 empty: 16 × ln(16 ÷ 7) = 13.2"], MON, TUE, empty, ["≈ 19, exact 14", "≈ 13, exact 12"]],
      // The larger of each pair; 4 + 2 + 1.25 + 0.375 = 7.625; 172.288 / 7.625 = 22.6; 16 ln(16/4) = 22.2.
      [["0.673 × 16² ÷ 7.63 = 22.6, at most 40", "4 empty: 16 × ln(16 ÷ 4) = 22.2"], MON, TUE, BOTH, ["≈ 19, exact 14", "≈ 13, exact 12", "≈ 22, exact 19"]],
      [["19 + 13 − 22 = 10", "exact: 7 riders came both days"], MON, TUE, BOTH, ["≈ 19, exact 14", "≈ 13, exact 12", "≈ 22, exact 19"]],
    ];
    want.forEach(([lines, mon, tue, both, estimates], i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      const said = at("change").length ? at("change") : at("sum");
      expect(said, `step ${i + 1}`).toEqual(lines);
      expect(strip("Monday"), `step ${i + 1}`).toEqual(mon);
      expect(strip("Tuesday"), `step ${i + 1}`).toEqual(tue);
      expect(strip("Both days, merged"), `step ${i + 1}`).toEqual(both);
      expect(at("estimate"), `step ${i + 1}`).toEqual(estimates);
    });
    expect(trace.steps.map((s) => s.phase)).toEqual(["hash", "hash", "hash", "hash", "estimate", "estimate", "merge", "intersect"]);
    expect(ALPHA).toBe(0.673);
  });

  it("captions each step with the run's own values", () => {
    expect(STEPS.map((s) => s.text)).toEqual([
      "r-1869 hashes to bits that start 0001, so it lands in register 1. The next bit is 1: rank 1.",
      "r-1508 starts 0110 then 01: register 6, rank 2. Half of all hashes give rank 1, a quarter rank 2.",
      "r-0412 opens the app again. Same bits, same register 11, same rank 1, so the sketch stays as it was.",
      "r-4993 also lands in register 11, with rank 3. The register held 1, so it now holds 3.",
      "All 34 opens are in and 5 registers are empty, so linear counting gives about 19 riders. 14 is exact.",
      "Tuesday's 25 opens fill a second sketch: about 13 riders, where 12 is exact.",
      "The merged sketch estimates 22 riders for both days, where 19 is exact. Adding the two days' exact counts gives 26.",
      "Riders on both days: 19 + 13 − 22 = 10, where 7 is exact. Each estimate's error lands in the answer.",
    ]);
  });

  it("tabulates the week, the overlaps, the engines and the sizing", () => {
    render(
      <>
        <Daily />
        <Week />
        <Overlaps />
        <Engines />
        <Sizing />
      </>,
    );
    expect(rows("Seven days per country, largest miss")).toEqual([
      ["PT", "13,942 to 14,151", "1.1%", "6.2%"],
      ["ES", "34,910 to 35,329", "1.6%", "3.6%"],
      ["FR", "55,643 to 56,231", "1.1%", "4.1%"],
    ]);
    expect(rows("One week of riders")).toEqual([
      ["PT", "98,208", "38,046", "37,911 (−0.4%)", "39,258 (+3.2%)"],
      ["ES", "246,148", "95,897", "96,328 (+0.4%)", "95,396 (−0.5%)"],
      ["FR", "391,741", "151,999", "151,357 (−0.4%)", "143,705 (−5.5%)"],
      ["all three", "", "285,239", "287,306 (+0.7%)", ""],
    ]);
    // 14,046 + 14,057 − 23,163 = 4,940 against 5,038; 37,911 + 96,328 − 133,743 = 496 against 703.
    expect(rows("Overlaps by inclusion–exclusion, p = 14")).toEqual([
      ["PT, Monday and Sunday", "5,038", "14,046 + 14,057 − 23,163 = 4,940", "−1.9%"],
      ["PT and ES, this week", "703", "37,911 + 96,328 − 133,743 = 496", "−29.4%"],
    ]);
    expect(rows("Where engines expose it").map((r) => r[0])).toEqual(["DuckDB", "Spark", "BigQuery", "Snowflake"]);
    // 20,000,000 x 365 = 7,300,000,000; 50 x 365 = 18,250 sketches x 16,414 B = 299.6 MB; 50 x 30 = 1,500 x 16,414 B = 24.6 MB.
    expect(rows("A year of unique riders")).toEqual([
      ["Kept for a year", "7,300,000,000 rows", "18,250 sketches, 299.6 MB"],
      ["Read for one month", "600,000,000 rows", "1,500 sketches, 24.6 MB"],
      ["Error", "none", "±0.81% two times in three"],
    ]);
    for (const table of screen.getAllByRole("table")) expect(table.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
  });

  it("types the run's outcomes and the arithmetic into the text", () => {
    const text = plain();
    for (const said of [
      "14,146 ids", "98,208", "38,046", "1,596,036", "1.6%", "6.2%", "about 9,400 of their 16,384", "703 out of 133,240",
      "about 1,083 riders", "703 fewer riders", "5 + 3 + 0.75 + 0.25 = 9", "0.673 × 256 ÷ 9 = 19.1", "16 × ln(16 ÷ 5) = 18.6",
      "estimate of 22 riders, where 19 is exact", "gives 26", "14,046 against 14,146", "1.04 ÷ 128, about 0.81%", "at most 51", "12 KiB",
    ]) {
      expect(text, said).toContain(said);
    }
    // 133,240 x 1.04 / 128 = 1,082.6.
    expect(Math.round((133240 * 1.04) / 128)).toBe(1083);
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
  });

  it("works the practice answers", () => {
    const text = plain();
    expect(text).toContain("2 to the power 12 is 4,096 registers. 1.04 ÷ √4,096 = 1.04 ÷ 64, about 1.63%. 4,096 × 6 bits = 24,576 bits, which is 3,072 bytes.");
    expect(text).toContain("Register 10, because 1010 is 10. The rest starts 0001, so the first 1-bit is in position 4: rank 4.");
    expect(text).toContain("[2, 3, 1, 2]");
    expect(16 * Math.log(16 / 8)).toBeCloseTo(11.09, 2);
    expect(text).toContain("16 × ln(16 ÷ 8) = 16 × 0.693, about 11");
    expect(text).toContain("100,000 + 80,000 − 178,000 = 2,000");
    expect(Math.round(178000 * 0.0081)).toBe(1442);
  });

  it("shows the two ideas and the production board", () => {
    expect(parts().lede).toContain("Count each rider once");
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Days do not add", "Store, then merge", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the production board", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(into("events")).toEqual(["api"]);
    expect(into("sketches")).toEqual(["sketcher"]);
    expect(into("check")).toEqual(["events", "sketches"]);
    expect(into("uniques")).toEqual(["sketches"]);
    // The readers never read events: a week comes from the sketches alone.
    expect(topic.edges.filter((e) => e.from === "events").map((e) => e.to).sort()).toEqual(["check", "sketcher"]);
  });

  it.each([false, true])("crosses no arrow with another, narrow=%s", (narrow) => {
    const runs = placeTiers(arch[SLUG], narrow).edges.flatMap(({ edge, points }) => points.slice(1).map((b, i) => ({ name: `${edge.from}>${edge.to}`, a: points[i], b })));
    expect(runs.length).toBeGreaterThan(0);
    const between = (v: number, p: number, q: number) => v > Math.min(p, q) && v < Math.max(p, q);
    const crossed = runs.flatMap((h) =>
      runs
        .filter((v) => v.name !== h.name && h.a[1] === h.b[1] && v.a[0] === v.b[0] && between(v.a[0], h.a[0], h.b[0]) && between(h.a[1], v.a[1], v.b[1]))
        .map((v) => `${h.name} x ${v.name}`),
    );
    expect(crossed).toEqual([]);
  });
});
