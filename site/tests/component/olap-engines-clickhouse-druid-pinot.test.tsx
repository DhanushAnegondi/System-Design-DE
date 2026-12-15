// A8 page parts: what the reader sees, against the ClickHouse 26.11 run (content/claims/a8.md): 350,000 ride starts
// at 600 stations in eight inserts of 43,750, four filters read before and after one merge, a rollup, a replacing
// table and a table that refuses its 21st part. The lit granules are checked against EXPLAIN's own counts, and the
// printed SQL and Python against the files the run used.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/olap-engines-clickhouse-druid-pinot";
import { Card, Engines, Grains, IndexCode, Inserts, Reads, Sizing, Stores } from "@/components/stages/olap-engines-clickhouse-druid-pinot/data";
import { after, before, capture, changes, QUERIES, RATIO, STEPS } from "@/components/stages/olap-engines-clickhouse-druid-pinot/scenes";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import curriculum from "@/generated/curriculum.json";
import { stripSqlComments } from "@/lib/sql";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "olap-engines-clickhouse-druid-pinot";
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

describe("Real-time OLAP engines", () => {
  it("is registered as a concept page in the storage track, linked from F4", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect(entry.kind).toBe("concept");
    expect(curriculum.topics.find((t) => t.slug === SLUG)?.track).toBe("storage");
    expect(entry.versions).toEqual({ clickhouse: "26.11.20.21", druid: "39.0.0", pinot: "1.6.0", snowflake: "current", aws: "current" });
    expect(capture.engine.version).toBe("26.11.20.21");
    const f4 = read("../../src/content/concepts/realtime-analytics-serving.mdx");
    expect(f4).toContain("[OLAP engines](/concepts/olap-engines-clickhouse-druid-pinot/) goes further on the last row and compares three of them.");
    expect(f4).toContain(`(/concepts/${SLUG}/)`);
    for (const link of ["/concepts/realtime-analytics-serving/", "/concepts/hyperloglog-distinct-counts/", "/concepts/materialized-datasets/", "/concepts/query-engines-over-the-lake/"]) expect(page(), link).toContain(`(${link})`);
  });

  // W16: what a reader copies is what the run executed. Any drift between the page and the file fails here.
  it("prints every SQL card exactly as the run's file holds it, less comments", () => {
    const [, ...split] = read("../../../sql/patterns/a8/cards.sql").split(/^-- step: (\w+)\n/m);
    const file = new Map<string, string>();
    for (let i = 0; i < split.length; i += 2) file.set(split[i], split[i + 1].trimEnd());
    const printed = [...page().matchAll(/<Card step="(\w+)"/g)].map((m) => m[1]);
    expect(printed).toEqual(["schema", "projection", "rollup", "status", "small_inserts"]);
    for (const step of printed) {
      const { container, unmount } = render(<Card step={step} />);
      const shown = [...container.querySelectorAll("pre code > span")].map((line) => line.textContent).join("\n");
      expect(shown, step).toBe(stripSqlComments(file.get(step)!));
      unmount();
    }
    expect(page()).not.toContain("```");
  });

  it("prints the index rule as the run's module holds it", () => {
    const source = read("../../../src/sdde/olap.py");
    const want = source.split("# code: start\n")[1].split("# code: end")[0].trimEnd();
    const { container } = render(<IndexCode />);
    const shown = [...container.querySelectorAll("pre code > span")].map((line) => line.textContent).join("\n");
    expect(shown).toBe(want);
    for (const name of ["def may_hold", "def keeps_time", "def granules", "def part_may_hold"]) expect(shown).toContain(name);
  });

  it("cites only cards in its registry entry, and lists at most 10 of them in Deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(40);
    expect(entry.cards.slice(0, new Set(used).size)).toEqual([...new Set(used)]);
    const dive = DEEP_DIVE[SLUG];
    expect(dive.length).toBeGreaterThan(0);
    expect(dive.length).toBeLessThanOrEqual(10);
    for (const [card] of dive) expect(entry.cards, card).toContain(card);
  });

  it("lights the granules EXPLAIN kept and dims the parts the min-max index skipped", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="a8" trace={trace}>
        <StepControls playerId="a8" />
        {stage}
      </PlayerProvider>,
    );
    const count = (selector: string) => container.querySelectorAll(selector).length;
    const explain = (state: typeof before, q: (typeof QUERIES)[number]) => state.queries[q].explain;
    // [query drawn or null, state] for the steps that draw parts; the counts come from EXPLAIN, not from the scene.
    const drawn: [(typeof QUERIES)[number] | null, typeof before, number][] = [
      [null, before, 1],
      [null, before, 8],
      ["station_hour", before, 8],
      ["station_week", before, 8],
      ["rider", before, 8],
      ["station_week", after, 1],
      ["hour_all", after, 1],
    ];
    expect(count("[data-part]")).toBe(0);
    drawn.forEach(([q, state, partsDrawn], i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(count("[data-part]"), `step ${i + 1}`).toBe(partsDrawn);
      const lit = q ? explain(state, q).PrimaryKey[2] : 0;
      const skippedParts = q ? explain(state, q)["Min-Max"][1] - explain(state, q)["Min-Max"][0] : 0;
      expect(count('[data-granule="read"]'), `step ${i + 1}`).toBe(lit);
      expect(count("[data-dim]"), `step ${i + 1}`).toBe(skippedParts);
      const cells = partsDrawn === 1 && state === after ? 43 : partsDrawn * 5;
      expect(count("[data-granule]"), `step ${i + 1}`).toBe(cells);
    });
    // The rollup's parts, the replacing table's two inserts, then 20 parts and one refused insert.
    const chips = () => [...container.querySelectorAll("[data-chip]")].map((c) => `${c.getAttribute("data-chip")}:${c.textContent}`);
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(chips()).toEqual(["lit:8,343", "lit:9,258", "plain:9,347", "plain:8,986", "plain:8,820", "plain:8,828", "plain:9,458", "plain:8,275"]);
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(chips()).toEqual(["lit:started 50,031", "lit:ended 49,030"]);
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(chips().filter((c) => c.startsWith("lit"))).toHaveLength(10);
    expect(chips().slice(-1)).toEqual(["refused:✕"]);
    expect(chips()).toHaveLength(21);
    expect([...container.querySelectorAll("[data-line]")].map((l) => l.textContent)).toEqual(["20 accepted, 10 slowed, 1 refused", "Code: 252 TOO_MANY_PARTS"]);
    expect(trace.steps.map((s) => s.phase)).toEqual(["insert", "insert", "read", "read", "read", "merge", "merge", "rollup", "replace", "limit"]);
  });

  it("captions each step with the run's own values", () => {
    expect(STEPS.map((s) => s.text)).toEqual([
      "The first 43,750 rides become part 202612_1_1_0, sorted by station, then time: 5 granules, one index key each.",
      "Each insert writes its own sorted part: 8 parts, 40 granules. Each part also keeps its lowest and highest event_time.",
      "Station 12, Thu 17:00 to 18:00: 1 part of 8 by time, then 1 granule of 5 by key. It reads 8,192 rows to count 23 rides.",
      "Station 12 has rows in every part, so one granule of each: 8 of 40, 65,536 rows read for 1,890 rides.",
      "rider_id is not in the sort key, so nothing is skipped: all 40 granules, 350,000 rows, for 12 rides.",
      "One merge: 202612_1_8_1, 43 granules. Station 12's week now sits in 1 granule, 8,192 rows read.",
      "Each small part held about a day, so the hour kept 1 part of 8. The merged part spans the week: 350,000 rows, not 43,750.",
      "Per insert, the view wrote rides_by_hour: station 1, Mon 19:00, is 2 rides in one part, 1 in another. countMerge makes 3.",
      "ride_status keeps the latest row per ride, but only at merges: a plain read counts 50,031 rides started, FINAL 1,001.",
      "One-row inserts in turn: 20 parts, the last 10 slowed, then insert 21 refused, Too many parts. Limits here: 10 and 20.",
    ]);
    // MI-3: a read-out of 3 lines at most on a 390-pixel phone.
    for (const s of STEPS) expect(s.text.length, s.text).toBeLessThanOrEqual(125);
    // 40 station changes over 44 marks = 0.909, at least the engine's 0.9; 5 over 6 = 0.83 in each small part.
    expect(RATIO).toBe(0.9);
    const merged = changes(after.marks[after.parts[0][0]]);
    expect([merged.count, merged.marks, merged.share >= RATIO]).toEqual([40, 44, true]);
    for (const [name] of before.parts) expect(changes(before.marks[name]).share).toBeCloseTo(5 / 6);
    // The hour got slower because one part now spans the week, not because event_time left memory.
    expect(STEPS[6].moment.lines).toEqual(["parts kept by time: 1 of 1, was 1 of 8", "350,000 rows read, was 43,750"]);
    expect(capture.keep_time.hour_all.explain.PrimaryKey).toEqual([1, 1, 42, 43]);
    expect(STEPS[0].moment.lines).toEqual(["43,750 rows: 4 × 8,192, then 10,982", "first keys: stations 1, 98, 201, 313, 444"]);
    // Every line of the drawing fits its 340-unit width at about 6.6 units a character.
    for (const s of STEPS) for (const line of [s.moment.head, ...s.moment.lines]) expect(line.length, line).toBeLessThanOrEqual(48);
  });

  it("tabulates the reads, grains, inserts, engines, sizing and stores", () => {
    render(
      <>
        <Reads />
        <Grains />
        <Inserts />
        <Engines />
        <Sizing />
        <Stores />
      </>,
    );
    expect(rows("Granules read and rows read, before and after the merge")).toEqual([
      ["station 12, Thu 17:00 to 18:00", "1 of 40, 8,192 rows", "1 of 43, 8,192 rows"],
      ["station 12, all week", "8 of 40, 65,536 rows", "1 of 43, 8,192 rows"],
      ["every station, Thu 17:00 to 18:00", "5 of 40, 43,750 rows", "43 of 43, 350,000 rows"],
      ["rider 4242, all week", "40 of 40, 350,000 rows", "43 of 43, 350,000 rows"],
    ]);
    // 350,000 / 288,743 = 1.2; / 69,659 = 5.0; / 4,200 = 83.3.
    expect(rows("The same week rolled up at three grains")).toEqual([
      ["nothing: raw rides", "350,000", "1.0"],
      ["station and minute", "288,743", "1.2"],
      ["station and hour", "69,659", "5.0"],
      ["station and day", "4,200", "83.3"],
    ]);
    expect(rows("Thirty one-row inserts, sent four ways")).toEqual([
      ["one after another, async on (the default)", "30"],
      ["all 30 rows in one INSERT", "1"],
      ["30 at once, async on, one 3-second buffer", "1"],
      ["30 at once, async off", "30"],
    ]);
    expect(rows("Three engines, the same jobs").map((r) => r[0])).toEqual(["ClickHouse 26.11", "Druid 39", "Pinot 1.6"]);
    // 2,000,000 / 86,400 = 23.1; x 10 / 101.6 / 3,600 = 54.7; x 5 = 116 and 273; 800,000,000 x 4,362,783 / 350,000 B
    // = 10.0 GB; the rider projection 800,000,000 x 3,951,326 / 350,000 B = 9.0 GB; one part a day: ceil(2,000,000 /
    // 8,192) = 245 granules x 400 days = 98,000, x 2 B (station_id only) = 0.2 MB; 800,000,000 / 5.0 = 160,000,000
    // x 24.73 B = 4.0 GB.
    expect(rows("Size estimate per replica: 2 million rides a day, kept 400 days")).toEqual([
      ["Rides a second", "23 on average, 55 in the 17:00 peak"],
      ["One insert every 5 seconds", "116 rows on average, 273 at the peak; 17,280 inserts a day"],
      ["Raw table", "800,000,000 rows, 10.0 GB and 9.0 GB for the rider projection, 98,000 granules; index keys 0.2 MB"],
      ["Hourly rollup with riders", "160,000,000 rows, 4.0 GB"],
    ]);
    expect(rows("Which serving store, for our stated targets").map((r) => r[0])).toEqual(["Key-value store (DynamoDB)", "Real-time OLAP engine", "Cloud warehouse", "Lake and a query engine (Trino)"]);
    const examples = screen.getAllByRole("table").filter((t) => !t.querySelector("caption")?.textContent?.startsWith("Size estimate"));
    expect(examples).toHaveLength(5);
    for (const table of examples) expect(table.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
  });

  it("types the run's outcomes and the arithmetic into the text", () => {
    const text = plain();
    for (const said of [
      "350,000 rows", "eight inserts", "four of 8,192 rows, and a last one that took the remaining 10,982", "reads 8,192 rows for 23 rides",
      "all 350,000 rows to find 12 rides", "350,000 rows in 43 granules", "40 of its 44 marks",
      "5 changes in 6 marks, 0.83", "71,315 rows before it, 69,659 after", "gives 1,653 riders, as the exact count does", "gives 1,883", "5.0 rides per row",
      "1.72 MB against 4.36 MB", "50,031 starts", "49,030 ends", "the answer is 1,001", "99,061 rows", "1,486,003 bytes against 99,105",
      "Inserts 11 to 20 were slowed, and the 21st failed", "stored as 6 rows", "3 rows.", "17,280 parts a day", "ours kept 1 of 43", "23, 24 and 16 rides",
      "min-max index kept 1 part of 8", "made 14 parts", "Thursday's part only, 50,031 rows", "7 granules, one a day, 57,344 rows",
      "still read 42 of 43 granules", "from 350,000 rows to 8,192", "3.95 MB more on disk against the table's 4.36 MB",
      "read 2 of 12 granules, 16,384 rows", "alone, all 99,061", "FINAL still counted 50,031 started", "sharded by ride_id, 1,001",
      "the rollup still counted 6; with one, 3", "100 covers about 8 minutes", "inserts hold 116 rows, far under the 1,000 advised",
      "8 for our week, so 500 charts a second read 500 × 65,536 = 32.8 million rows", "passes 131,072, twice our healthy 65,536",
      "57,344 rows, seven times the 8,192 of the merged monthly table", "ReplicatedAggregatingMergeTree for the rollup", "ReplicatedReplacingMergeTree for the status table",
    ]) {
      expect(text, said).toContain(said);
    }
    for (const gone of ["16 milliseconds", "at any scale", "8.2 million", "Partition by month", "fixed offsets", "within the advised", "Each insert writes at least"]) expect(text, gone).not.toContain(gone);
    // Every number above is the run's: day partitions, the index kept in memory, the projection, the status table,
    // two shards, and a retry through the view.
    const reads = capture.reads as Record<string, number[]>;
    expect([capture.daily.parts_before, capture.daily.parts.length, reads["daily-hour_all"][0], reads["daily-station_week"][0]]).toEqual([14, 7, 50031, 57344]);
    expect(reads["keep-hour_all"][0]).toBe(341808);
    expect([reads["after-rider"][0], reads["projection-rider"][0], (capture.projection.parts[2] / 1e6).toFixed(2)]).toEqual([350000, 8192, "3.95"]);
    expect([capture.status.open_station.station.explain.PrimaryKey, reads["open-station"][0], reads["open-ride"][0]]).toEqual([[2, 2, 2, 12], 16384, 99061]);
    expect(reads["status-final"]).toEqual([99061, 1486003]);
    expect(capture.status.shards.status_spread).toEqual(capture.status.plain);
    expect(capture.status.shards.status_keyed).toEqual(capture.status.final);
    expect(capture.retry).toEqual({ plain: 6, window: 3, rollup_plain: 6, rollup_window: 3 });
    expect(reads["before-station_week"][0] * 500).toBe(32_768_000);
    expect(Math.round((100 * 5) / 60)).toBe(8);
    expect(capture.rollup.read).toEqual([[12, "2026-12-10 17:00:00", 23, 23], [12, "2026-12-10 18:00:00", 24, 24], [12, "2026-12-10 19:00:00", 16, 16]]);
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
  });

  it("works the practice answers", () => {
    const text = plain();
    expect(800_000_000 / 400).toBe(2_000_000);
    expect((2_000_000 / 8_192).toFixed(1)).toBe("244.1");
    expect(Math.ceil(2_000_000 / 8_192) * 400).toBe(98_000);
    expect(Math.round(8_192 / (2_000_000 / 24_000))).toBe(98);
    expect(98_000 * 2).toBe(196_000);
    expect(text).toContain("2,000,000 ÷ 8,192 = 244.1, so 245 granules, and 400 days make 98,000. A granule holds about 98 of the 24,000 stations, so the station changes at every mark and only the 2-byte station stays in memory: 98,000 × 2 = 196,000 bytes, about 0.2 MB.");
    expect(Math.round(1000 / 55)).toBe(18);
    expect(Math.round((1000 * 5) / 60)).toBe(83);
    expect(text).toContain("1,000 ÷ 55, about 18 seconds");
    expect(text).toContain("1,000 × 5 = 5,000 seconds, about 83 minutes");
    expect(text).toContain("1,000 − 990 = 10 rides still started");
    expect(40 + 35 + 30 + 25 + 20 + 10).toBe(160);
    expect(text).toContain("Adding gives 160");
  });

  it("shows the two ideas and the production board", () => {
    expect(parts().lede).toContain("Serve fresh analytics");
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["A merge and two reads", "What a rollup keeps", "In production"]);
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
    expect(into("raw")).toEqual(["loader"]);
    expect(into("status")).toEqual(["loader"]);
    // The view runs inside each insert, so the insert job is the rollup's only writer; the portal reads only the API.
    expect(into("rollup")).toEqual(["loader"]);
    expect(into("api")).toEqual(["raw", "rollup", "status"]);
    expect(into("portal")).toEqual(["api"]);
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
