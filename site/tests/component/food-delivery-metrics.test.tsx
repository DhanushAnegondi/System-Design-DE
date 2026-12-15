// G9 page parts against values worked out by hand from content/claims/g9.md. Nothing is run: the sizes are arithmetic from
// assumed inputs, the stage is a simulation of the sheet's arithmetic, and the tables are the sheet's definitions and causes.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/food-delivery-metrics";
import * as data from "@/components/stages/food-delivery-metrics/data";
import {
  allowedRemainder, dailyCount, dedupKeys, delivered, eventsADay, explained, latestStart, liveCount, megabytes, meanOfRatios, median, orderEvents, peakDeliveredHour,
  peakEventsPerSecond, ratioOfTotals, utilisation, windowsADay,
} from "@/components/stages/food-delivery-metrics/rules";
import { CAPTIONS, FRAMES, trace } from "@/components/stages/food-delivery-metrics/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "food-delivery-metrics";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

// Through a variable: Vite rewrites a `new URL` written in place into an asset address.
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/questions/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

const cells = (name: RegExp) =>
  [...screen.getByRole("table", { name }).querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));

describe("food delivery metrics", () => {
  it("is registered as a 25 minute docs question that cites only listed cards, in the body and in deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(25);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(15);
    for (const id of used) expect(entry.cards, id).toContain(id);
    // Every listed card backs a sentence in the body, a board node or the deep dive.
    const onBoard = arch[SLUG].nodes.flatMap((n) => n.cards ?? []);
    for (const id of entry.cards) expect([...used, ...onBoard, ...DEEP_DIVE[SLUG].map(([card]) => card)], id).toContain(id);
    expect(DEEP_DIVE[SLUG].length).toBeGreaterThan(3);
    expect(DEEP_DIVE[SLUG].length).toBeLessThanOrEqual(10);
    for (const [id] of DEEP_DIVE[SLUG]) expect(entry.cards, id).toContain(id);
  });

  // 120,000 x 4% = 4,800 cancelled, 115,200 delivered; 0.6 x 115,200 / 3 = 23,040; 23,040 x 20 / (12,000 x 60) = 460,800 / 720,000 = 64%;
  // 115,200 x 4 + 4,800 x 2 = 470,400, + 30,000 = 500,400; 0.6 x 470,400 / 10,800 = 26.13; 26.1 x 7,200 = 187,920 keys, x 200 B = 37.6 MB; 1,440 / 5 = 288.
  it("works out the orders, events, peak rate, state and windows", () => {
    expect(delivered(120_000, 0.04)).toBe(115_200);
    expect(peakDeliveredHour(115_200, 0.6, 3)).toBe(23_040);
    expect(utilisation(23_040, 20, 12_000)).toBe(0.64);
    expect(orderEvents(115_200, 4_800)).toBe(470_400);
    expect(eventsADay(470_400, 15_000)).toBe(500_400);
    expect(peakEventsPerSecond(470_400, 0.6, 3)).toBe(26.1);
    expect(dedupKeys(26.1, 2)).toBe(187_920);
    expect(megabytes(187_920, 200)).toBeCloseTo(37.584, 3);
    expect(windowsADay(5)).toBe(288);
    render(
      <>
        <data.Size />
        <data.Scale />
      </>,
    );
    expect(cells(/Estimated, assuming 120,000 orders a day/)).toEqual([
      ["Delivered orders a day", "115,200 of 120,000"],
      ["Events a day", "500,400, about 6 a second"],
      ["Order events a second in the peak hours", "26.1"],
      ["Dedup state for 2 hours at the peak", "about 188,000 keys, 38 MB"],
      ["Windows a day", "288 (276 or 300 when the clocks change)"],
    ]);
    // 10 times: 26.1 x 10 x 7,200 = 1,879,200 keys, 375.84 MB; 100 times: 18,792,000 keys, 3,758.4 MB.
    expect(cells(/10 and 100 times the orders/)).toEqual([
      ["Events a day", "500,400", "5,004,000", "50,040,000"],
      ["Order events a second at the peak", "26.1", "261", "2,610"],
      ["Dedup keys held for 2 hours", "187,920", "1,879,200", "18,792,000"],
      ["State for those keys", "38 MB", "376 MB", "3.76 GB"],
      ["Windows a day", "288", "288", "288"],
    ]);
  });

  // c7 (336, 480) and c9 (96, 240): 432 / 720 = 0.6 against (0.7 + 0.4) / 2 = 0.55. Practice 1: 630 / 1,200 = 0.525 against (0.6 + 0.7 + 0.2) / 3 = 0.5.
  // Window A 18, 24, 31 has median 24, B has 52: (24 + 52) / 2 = 38 against the median of all four, (24 + 31) / 2 = 27.5.
  it("adds busy and on-shift minutes before dividing, and cannot rebuild a median from medians", () => {
    expect(ratioOfTotals([[336, 480], [96, 240]])).toBe(0.6);
    expect(meanOfRatios([[336, 480], [96, 240]])).toBeCloseTo(0.55, 10);
    expect(ratioOfTotals([[360, 600], [210, 300], [60, 300]])).toBe(0.525);
    expect(meanOfRatios([[360, 600], [210, 300], [60, 300]])).toBeCloseTo(0.5, 10);
    expect(median([18, 24, 31])).toBe(24);
    expect((median([18, 24, 31]) + median([52])) / 2).toBe(38);
    expect(median([18, 24, 31, 52])).toBe(27.5);
  });

  // Day: truth 115,200; daily 115,200 - 230 = 114,970; live 115,200 - 300 + 72 = 114,972; +2 = -300 + 72 + 230; 0.001 x 114,970 = 114.97 so 114.
  // Hour: truth 23,040 + 37 = 23,077; live 23,077 - 58 + 12 = 23,031; -9 = -58 + 12 + 37. Practice 3: 79,900, 79,890, -10; 0.001 x 79,900 = 79.9, so 85 fails.
  it("explains the live minus daily gap by its three counted causes", () => {
    const day = { late: 300, repeated: 72, corrected: 230 };
    expect(dailyCount(115_200, day)).toBe(114_970);
    expect(liveCount(115_200, day)).toBe(114_972);
    expect(liveCount(115_200, day) - dailyCount(115_200, day)).toBe(2);
    expect(explained(day)).toBe(2);
    expect(allowedRemainder(114_970)).toBe(114);
    const hour = { late: 58, repeated: 12, corrected: 37 };
    expect(dailyCount(23_077, hour)).toBe(23_040);
    expect(liveCount(23_077, hour)).toBe(23_031);
    expect(liveCount(23_077, hour) - 23_040).toBe(-9);
    expect(explained(hour)).toBe(-9);
    const practice = { late: 150, repeated: 40, corrected: 100 };
    expect([dailyCount(80_000, practice), liveCount(80_000, practice), explained(practice)]).toEqual([79_900, 79_890, -10]);
    expect(allowedRemainder(79_900)).toBe(79);
    expect(85).toBeGreaterThan(allowedRemainder(79_900));
    // 08:00 less a 1 hour build and a half-hour reconciliation is 06:30; the retry stops at 06:00, before it.
    expect(latestStart(8 * 60, 90)).toBe("06:30");
  });

  // The 18:00 hour in eight steps: each step changes the boxes below, and the changed boxes carry the accent border.
  it("walks the hour in eight steps with the changed boxes in the accent border", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const value = (id: string) => container.querySelector(`[data-value="${id}"]`)!.textContent;
    const lit = () => ["live", "daily", "state"].filter((id) => container.querySelector(`[data-box="${id}"]`)!.className.includes("border-accent"));
    const noBuild = "not loaded: no build has run for this day";
    const onlyStream = "live: only the stream job has a figure";
    const expected = [
      ["-", "-", "-", []],
      ["provisional: the 18:55 window is still open, so the hour's count can still change", noBuild, onlyStream, ["live", "daily", "state"]],
      ["the window closed at 19:05: late events are counted in the quarantine topic, 58 in this hour", noBuild, onlyStream, ["live"]],
      ["23,031 delivered orders, provisional", noBuild, onlyStream, ["live"]],
      ["23,031 delivered orders, provisional", "building: reads the history tables at one recorded position, into a build copy", onlyStream, ["daily"]],
      ["23,031 delivered orders, provisional", "23,040 delivered in the build copy; the three causes explain the gap, nothing unexplained", "live: the copy passed and is not swapped yet", ["daily", "state"]],
      ["replaced: the dashboard shows the daily figure for this day", "23,040 delivered, version 1, closed", "closed: finance reads 23,040 through the view", ["live", "daily", "state"]],
      ["replaced: the dashboard shows the daily figure for this day", "23,040 delivered, version 1, final", "final: a later change is a restated version, never an edit", ["daily", "state"]],
      ["replaced: the dashboard shows the daily figure for this day", "version 2, restated, with its reason; version 1 is kept for reports that used it", "final: restated as a new version", ["daily", "state"]],
    ] as const;
    let step = 0;
    for (const [live, daily, state, marked] of expected) {
      if (step > 0) fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect([value("live"), value("daily"), value("state")], `step ${step}`).toEqual([live, daily, state]);
      expect(lit(), `step ${step}`).toEqual(marked);
      step += 1;
    }
    expect(step).toBe(9);
    expect(trace.steps).toHaveLength(8);
    expect(FRAMES).toHaveLength(9);
    // A box keeps a fixed minimum height so Next does not move while stepping, and scrolls clear of the sticky step bar (batch 33 and 34).
    const box = container.querySelector('[data-box="live"]')!;
    for (const name of ["min-h-[5.5rem]", "sm:min-h-[4.5rem]", "scroll-mb-44", "sm:scroll-mb-34!", "scroll-mt-24", "lg:scroll-mt-0"]) expect(box.className, name).toContain(name);
  });

  it("words each caption in one short line and keeps three phases: live, closed, final", () => {
    expect(CAPTIONS[2]).toBe("19:10. Operations see 23,031 delivered orders for the hour, marked provisional.");
    expect(CAPTIONS[4]).toBe("Live minus daily is -9, and the causes -58, +12 and +37 add up to it.");
    expect(CAPTIONS[6]).toBe("Seven days after the close the day is final. Month-end reports use final days.");
    expect(trace.phases.map((p) => p.label)).toEqual(["Live", "Closed", "Final"]);
    expect(trace.steps.map((s) => s.phase)).toEqual(["live", "live", "live", "live", "live", "closed", "final", "final"]);
    // MI-3: a caption is at most 90 characters, a box value at most 100, so each fits 3 lines on a phone.
    expect(CAPTIONS).toHaveLength(8);
    for (const said of CAPTIONS) expect(said.length, said).toBeLessThanOrEqual(90);
    for (const { frame } of FRAMES) for (const said of Object.values(frame)) expect(said.length, said).toBeLessThanOrEqual(100);
    // PA-2: no countdown.
    expect([...CAPTIONS, ...FRAMES.flatMap(({ frame }) => Object.values(frame))].join(" ")).not.toMatch(/time left|remaining|countdown|\bin \d+ (minutes|days)\b/i);
  });

  it("states the definitions, causes and states in tables of at most five rows and four columns", () => {
    render(
      <>
        <data.Definitions />
        <data.Causes />
        <data.DayExample />
        <data.States />
        <data.Choices />
        <data.MoreChoices />
      </>,
    );
    const tables = [cells(/definitions both paths use/), cells(/four causes of a difference/), cells(/Estimated, assuming one day with 300 late/), cells(/states of a day/), cells(/How many paths/), cells(/Where the live path starts/)];
    expect(tables.map((t) => t.length)).toEqual([5, 4, 5, 4, 3, 4]);
    for (const row of tables.flat()) {
      expect(row.length).toBeLessThanOrEqual(4);
      for (const cell of row) expect(cell.length, cell).toBeLessThanOrEqual(80);
    }
    expect(tables[0].map((r) => r[0])).toEqual(["Orders placed", "Orders delivered", "Delivery minutes", "Busy minutes", "On-shift minutes"]);
    expect(tables[0][3]).toEqual(["Busy minutes", "minutes with one order or more in hand; two orders count once", "cut at the window edge"]);
    expect(tables[1].map((r) => r[0])).toEqual(["Late events", "Repeats the state did not hold", "Corrections after delivery", "Open shifts"]);
    expect(tables[2]).toEqual([
      ["Delivered truth", "115,200"],
      ["Daily: the truth less 230 corrected", "114,970"],
      ["Live: the truth less 300 late plus 72 repeated", "114,972"],
      ["Live minus daily", "+2"],
      ["The causes: -300 + 72 + 230", "+2"],
    ]);
    expect(tables[3].map((r) => r[0])).toEqual(["live", "closed", "final", "restated"]);
    expect(tables[4][0][2]).toBe("figures within a minute, or events for other consumers");
  });

  it("gives each of the seven failures a way to notice and repair it", () => {
    const { container } = render(<data.Faults />);
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(7);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    expect(rows[1][1]).toContain("after a job start with no state");
    expect(rows[3][2]).toContain("last event plus 30 minutes");
    expect(rows[5][2]).toContain("without a second swap");
    // A repair that waits on a person names who resets it: the on-call engineer starts the held build, and finance sees not loaded, never 0.
    expect(rows[6][2]).toContain("The on-call engineer starts it once the feed has caught up");
    expect(rows[6][2]).toContain("not loaded, never 0");
  });

  it("states each rule with its condition", () => {
    const text = plain();
    for (const said of [
      "both paths compute the same definition, the daily path owns the answer for a finished day, and a difference is explained by a counted cause, not by a tolerance alone",
      "So a figure's age is the feed's lag plus the target lag", "Estimated, assuming the 5-minute feed of OLTP replication in five minutes, a figure is about 6 minutes old, not 1",
      "The minimum target lag is 60 seconds, and a refresh that takes longer than the lag exceeds it", "We take two, because dispatch needs the courier state within seconds (assumed)",
      "The stream job is the only writer of the serving table", "an event loader only appends to order_events_raw",
      "(336 + 96) / (480 + 240) = 432 / 720 = 60 percent", "(24 + 52) / 2 = 38.0", "(24 + 31) / 2 = 27.5", "from 45 up to 60",
      "By default Flink's Kafka source uses the timestamp embedded in the Kafka record", "Days before that time keep the figures computed with the old definition",
      "fires when the watermark passes the end of a window, and not before", "about 12,000 courier keys holding about 7,700 open orders (23,040 x 20 / 60 = 7,680)", "adds an idle timeout",
      "That is a promise about its state, not about the serving table", "holds each id for 2 hours (assumed)", "sends a second accepted that is not a repeat",
      "is dropped as late, so it goes to the quarantine topic and is not counted again", "Allowed lateness defaults to 0, so late elements are dropped", "it is one total per operator with no event time or type",
      "does not say whether it counts records sent to a side output", "A window's on-time result fires when the watermark passes the window's end",
      "taking no more events, when the watermark passes its end plus our 5 minutes of allowed lateness", "Two hours is far longer than the 10 minutes a window is open on a busy evening",
      "takes for each key the row with the highest position at or below the recorded position", "It never reads the broker",
      "A net of +2 hides three causes of 300, 230 and 72, so a tolerance on the net is not a check", "0.001 x 114,970 = 114.97, so at most 114 orders (assumed)",
      "A net of zero with large counters is a pass that still gets read", "23,077", "-58 + 12 + 37", "For a finished day the daily path wins",
      "keeps each day's windows for 7 days after the latest closed day (ours)", "the latest start is 06:30, and our retry stops at 06:00",
      "A correction found within 7 days makes a new version that is still closed, and one found later makes a restated version", "so no row is shown without its state",
      "The rerun rebuilds the day from the same recorded position", "One run of the daily job runs at a time", "while the old version stays",
      "At 10 times the volume the stream job holds 376 MB of dedup state, at 100 times 3.76 GB", "1,879,200", "18,792,000", "Both paths use one time zone",
    ]) expect(text, said).toContain(said);
    expect(page()).not.toContain("```");
    expect(page().replaceAll("Real-time analytics serving", "")).not.toMatch(/\bquiet|\breal\b|—|time left|remaining|countdown/i);
    // The sheet's check: late data is stated only as its cards say, never that Spark drops it.
    expect(text).not.toMatch(/Spark[^.]*\bdrops?\b/i);
    // At most 7 h2 including Practice (HI-4), Practice last.
    const h2 = page().match(/<h2 id="[^"]+">[^<]+<\/h2>/g)!;
    expect(h2).toHaveLength(7);
    expect(h2[6]).toContain("Practice");
    // The page names no command or query: setting and view names stay in text.
    expect(page()).not.toMatch(/<CodeCard|<[A-Za-z]*Sql /);
    for (const link of ["/concepts/cdc-to-lakehouse/", "/concepts/metrics-on-a-model/", "/concepts/realtime-analytics-serving/", "/concepts/event-time-watermarks/", "/concepts/late-data-into-closed-partitions/", "/concepts/windows-and-stream-joins/", "/concepts/windowed-deduplication/", "/concepts/batch-elt-warehouse/", "/concepts/source-target-reconciliation/", "/concepts/flink-state-checkpoints/", "/concepts/batch-stream-or-replay/", "/questions/replicate-oltp-to-lake/"]) expect(page(), link).toContain(`(${link})`);
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    for (const said of [
      "(360 + 210 + 60) / (600 + 300 + 300) = 630 / 1,200 = 52.5 percent", "(60 + 70 + 20) / 3 = 50 percent", "Its 25 delivery minutes belong to 4 March",
      "80,000 - 100 = 79,900", "80,000 - 150 + 40 = 79,890", "Live minus daily is -10", "0.001 x 79,900 = 79.9, and 85 is above it",
      "The latest start is 08:00 - 1:30 = 06:30", "at 06:00 it alerts and the on-call engineer starts the build once the feed has caught up", "finance is told it is not loaded, not 0",
    ]) expect(text, said).toContain(said);
    for (const answer of page().match(/Strong: [^\n]+/g)!) expect(answer).toMatch(/Strong: .+Weak: .+/);
  });

  it("opens on the idea board and offers the production board", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    expect(container.textContent).toContain("Try it: press Next");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["One idea", "In production"]);
    const tab = screen.getByRole("tab", { name: "In production" });
    act(() => void fireEvent.click(tab));
    const panel = document.getElementById(tab.getAttribute("aria-controls")!)!;
    expect(within(panel).getByTestId("board-wide").querySelectorAll("path[data-wire]").length).toBe(arch[SLUG].edges.length);
  });

  it("draws each writer of the sheet's board", () => {
    const topic = arch[SLUG];
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes).toHaveLength(12);
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    // The API writes the database and its outbox; the relay writes Kafka; the stream job writes the serving table; the feed, the loader and the
    // daily build each write their own Snowflake tables; the dashboard writes nothing.
    expect(into("db")).toEqual(["api"]);
    expect(into("relay")).toEqual(["db"]);
    expect(into("kafka")).toEqual(["relay"]);
    expect(into("stream")).toEqual(["kafka"]);
    expect(into("serving")).toEqual(["stream"]);
    expect(into("loader")).toEqual(["kafka"]);
    expect(into("feed")).toEqual(["db"]);
    expect(into("snowflake")).toEqual(["daily", "feed", "loader"]);
    // Operations read the serving table and finance the daily tables, each through its own arrow, so no two arrows share an arrowhead.
    expect(into("dash")).toEqual(["serving"]);
    expect(into("finance")).toEqual(["snowflake"]);
    expect(into("api")).toEqual([]);
    expect(topic.edges.filter((e) => e.from === "dash" || e.from === "finance")).toEqual([]);
    for (const [id, icon] of [["db", "postgres"], ["snowflake", "snowflake"], ["kafka", "kafka"], ["stream", "flink"], ["serving", "dynamodb"], ["daily", "dbt"]] as const) {
      expect(topic.nodes.find((n) => n.id === id)!.icon, id).toBe(icon);
    }
  });

  it.each([false, true])("crosses no wire with another, narrow=%s", (narrow) => {
    const topic = arch[SLUG];
    const lines = placeTiers(topic, narrow).edges.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
    expect(lines.length).toBe(topic.edges.length);
    // Two arrows that end at one point share an arrowhead (batch 35 design review).
    const ends = placeTiers(topic, narrow).edges.map(({ points }) => points[points.length - 1].map(Math.round).join(","));
    expect(new Set(ends).size, topic.slug).toBe(ends.length);
    // An upright run and a level run cross when each passes strictly inside the other's span.
    const between = (v: number, a: number, b: number) => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1;
    const crossed = lines.flatMap((a) =>
      lines.flatMap((b) =>
        a !== b && a.runs.some(([p, q]) => Math.abs(p[0] - q[0]) < 0.01 && b.runs.some(([r, s]) => Math.abs(r[1] - s[1]) < 0.01 && between(p[0], r[0], s[0]) && between(r[1], p[1], q[1])))
          ? [`${a.name} x ${b.name}`]
          : [],
      ),
    );
    expect(crossed, topic.slug).toEqual([]);
  });
});
