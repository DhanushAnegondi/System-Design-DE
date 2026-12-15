// B8 page parts: what the reader sees, against values worked out by hand from content/claims/b8.md.
// Docs only: nothing is run, so the numbers are the sheet's arithmetic from its assumed sizes.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/spark-joins-and-aqe";
import { BroadcastCopies, FourTables, GuestKey, SliceSizes, WhichWay } from "@/components/stages/spark-joins-and-aqe/data";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "spark-joins-and-aqe";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("spark joins and adaptive execution", () => {
  it("is registered as a docs concept page that cites only listed cards", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect(entry.kind).toBe("concept");
    expect(entry.evidence).toBe("docs");
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(20);
    for (const id of used) expect(entry.cards, id).toContain(id);
  });

  it("moves what each strategy moves, and sorts only for sort-merge", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="b8" trace={trace}>
        <StepControls playerId="b8" />
        {stage}
      </PlayerProvider>,
    );
    const held = (kind: "ride" | "station") =>
      [0, 1, 2].map((worker) =>
        [...container.querySelectorAll(`[data-${kind}][data-worker="${worker}"]`)]
          .sort((a, b) => Number(a.getAttribute("data-slot")) - Number(b.getAttribute("data-slot")))
          .map((chip) => chip.textContent)
          .join(" "),
      );
    const how = () => container.querySelector("[data-how]")!.textContent;
    expect(held("ride")).toEqual(["D B C", "A F D", "E A B"]);
    expect(held("station")).toEqual(["A B", "C D", "E F"]);
    const want: [string[], string[], string][] = [
      [["D B C", "A F D", "E A B"], ["A B C D E F", "A B C D E F", "A B C D E F"], "each ride looks up its station"],
      [["D A D A", "B E B", "C F"], ["A D", "B E", "C F"], "each ride looks up its station"],
      [["A A D D", "B B E", "C F"], ["A D", "B E", "C F"], "both sides read in key order"],
    ];
    want.forEach(([rides, stations, said], i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(held("ride"), `step ${i + 1}`).toEqual(rides);
      expect(held("station"), `step ${i + 1}`).toEqual(stations);
      expect(how(), `step ${i + 1}`).toBe(said);
    });
    expect(trace.steps.map((s) => s.phase)).toEqual(["broadcast", "hash", "merge"]);
  });

  it("computes the slice sizes, copies and guest key from the assumed sizes", () => {
    render(
      <>
        <FourTables />
        <SliceSizes />
        <BroadcastCopies />
        <GuestKey />
      </>,
    );
    expect(rows("The four tables, sizes assumed").map((r) => [r[0], r[1]])).toEqual([
      ["rides", "40 GB a day"],
      ["payments", "30 GB"],
      ["members", "3 GB"],
      ["stations", "4 MB"],
    ]);
    // 40 GB / 200, 30 GB / 200, 400 GB / 200, 400 GB / 200 MB.
    expect(rows("Estimated, assuming even keys and shuffled size equal to table size").map((r) => r.slice(1))).toEqual([
      ["200", "200 MB"],
      ["200", "150 MB"],
      ["200", "2 GB"],
      ["2,000", "200 MB"],
    ]);
    // 4 MB x 50 and 2 GB x 50.
    expect(rows("Estimated, assuming 50 workers with one copy each").map((r) => r[1])).toEqual(["200 MB", "100 GB"]);
    // 0.3 x 40 GB; 28 GB / 200; 5 x 140 MB.
    expect(rows("Estimated, assuming 30% of rides are guest").map((r) => r[1])).toEqual(["12 GB", "140 MB", "12.14 GB", "700 MB"]);
  });

  it("tabulates the three ways and lists the four adaptive changes", () => {
    render(<WhichWay />);
    expect(rows("Which way fits").map((r) => [r[0], r[2]])).toEqual([
      ["Broadcast hash", "no"],
      ["Shuffle hash", "no"],
      ["Sort-merge", "yes, both sides"],
    ]);
    const changes = plain().split("Here are four changes it can make in Spark 4.3.")[1].split("<Reveal")[0];
    expect([...changes.matchAll(/^- (.+?)(?:,| when| only)/gm)].map((m) => m[1])).toEqual(["Sort-merge becomes broadcast", "Sort-merge becomes shuffle hash", "Small slices are merged", "A skewed slice is split"]);
    for (const table of screen.getAllByRole("table")) expect(table.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
  });

  it("states each setting and each repair with its condition", () => {
    const text = plain();
    for (const said of [
      "10 MB", "-1", "300 seconds", "200 by default", "3.2.0", "256MB", "5.0", "spark.sql.adaptive.coalescePartitions.parallelismFirst",
      "ignores the 64 MB advisory size", "1 MB", "EXPLAIN COST", "ANALYZE TABLE", "spark.sql.adaptive.forceOptimizeSkewedJoin",
      "spark.sql.adaptive.maxShuffledHashJoinLocalMapThreshold", "spark.sql.adaptive.coalescePartitions.initialPartitionNum",
      "broadcast nested loop", "isRuntime=true",
      // The day replacement.
      "static INSERT OVERWRITE", "hidden partition", "ride_day", "confirmed stopped", "published version", "empty result",
      // Duplicate station rows and the guest split.
      "never changes", "Equal counts alone", "<=>", "union by column name", "at most one row",
      // Not covered.
      "Streaming joins",
    ]) expect(text, said).toContain(said);
    // The dimensions are the latest copy, which a rerun of an old day must say.
    expect(text).toContain("as the last extract wrote them");
    // Raising the timeout is not the repair.
    expect(text).toContain("Raising the timeout does not shrink the table");
    expect(page()).not.toContain("```");
    expect(page()).not.toContain("<CodeCard");
  });

  it("guards the inputs against a half-written extract", () => {
    const text = plain();
    // Checking the mark before the write lets an early start overwrite the day with nothing.
    expect(text).toContain("starts reading only after");
    // A crashed extract of another day must not leave members or stations half written.
    expect(text).toContain("each table in one commit. Last, it writes the day's completion mark");
    // The mark pins the inputs: the join reads exactly the snapshots it names.
    expect(text).toContain("names the four new snapshots");
    // The key check and the join must see the same rows, even if an extract commits between them.
    expect(text).toContain("VERSION AS OF, for both the key check and the join");
  });

  it("asks five practice questions that carry their own numbers", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    // 5 x 100 MB; 1,000,000 + 5,000; 1,000 - 20; 700 rides in the second part.
    for (const said of ["500 MB", "1,005,000", "980", "700", "1,000"]) expect(text, said).toContain(said);
    expect(text).toContain("Spark 4.3, with adaptive execution on");
  });

  it("opens on the choosing idea and the production board", () => {
    expect(parts().lede).toContain("copy");
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Plan can change", "In production"]);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    for (const node of arch[SLUG].nodes) {
      expect(within(document.body).getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    }
  });

  it("draws each writer of the sheet's board table", () => {
    const topic = arch[SLUG];
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes).toHaveLength(11);
    expect(topic.edges).toHaveLength(10);
    expect(into("api")).toEqual(["web"]);
    expect(into("appdb")).toEqual(["api"]);
    expect(into("extract")).toEqual(["appdb"]);
    expect(into("raw")).toEqual(["extract"]);
    expect(into("spark")).toEqual(["raw", "scheduler"]);
    expect(into("enriched")).toEqual(["spark"]);
    expect(into("report")).toEqual(["enriched"]);
    expect(into("ops")).toEqual(["report"]);
    expect(into("alert")).toEqual(["spark"]);
  });
});
