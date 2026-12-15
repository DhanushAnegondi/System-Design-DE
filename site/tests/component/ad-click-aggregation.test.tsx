// G13 page parts against values worked out by hand from content/claims/g13.md. Nothing is run: the sizes are arithmetic from assumed
// inputs, the stage is a simulation of the sheet's example (ad a17, 14 March), and the tables are the sheet's.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/ad-click-aggregation";
import * as data from "@/components/stages/ad-click-aggregation/data";
import {
  backlog, catchUp, catchUpCapacity, checkpointSeconds, clickAmount, comparisons, gapPercent, headroom, hotRate, idState, impressionAmount, keepUp, lagGrowth, liveTotal, mb, gb, money, receiveMinutes, split, storeWrites, windowState,
} from "@/components/stages/ad-click-aggregation/rules";
import { CAPTIONS, FRAMES, trace } from "@/components/stages/ad-click-aggregation/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "ad-click-aggregation";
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

describe("ad click aggregation", () => {
  it("is registered as a 25 minute docs question that cites only listed cards, in the body and in deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(25);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    for (const id of used) expect(entry.cards, id).toContain(id);
    // Every listed card backs a sentence in the body, a board node or the deep dive.
    const onBoard = arch[SLUG].nodes.flatMap((n) => n.cards ?? []);
    for (const id of entry.cards) expect([...used, ...onBoard, ...DEEP_DIVE[SLUG].map(([card]) => card)], id).toContain(id);
    expect(DEEP_DIVE[SLUG].length).toBeGreaterThan(3);
    expect(DEEP_DIVE[SLUG].length).toBeLessThanOrEqual(10);
    for (const [id] of DEEP_DIVE[SLUG]) expect(entry.cards, id).toContain(id);
  });

  // 20,000 + 200 = 20,200; x 3 = 60,600; 60,600 x 200 = 12,120,000 B; 60,600 / 5,000 = 12.12 -> 13; backlog 60,600 x 3,600 = 218,160,000;
  // spare 218,160,000 / 3,600 = 60,600; capacity 121,200; / 5,000 = 24.24 -> 25; 1,745,280,000 x 200 = 349.056 GB; x 7 x 3 = 7,330 GB.
  it("works out the partitions from the rates", () => {
    expect(keepUp(60_600, 5_000)).toBe(13);
    expect(backlog(60_600, 3_600)).toBe(218_160_000);
    expect(catchUpCapacity(60_600, 3_600, 1)).toBe(121_200);
    expect(catchUp(60_600, 3_600, 1, 5_000)).toBe(25);
    expect(gb(1_745_280_000 * 200)).toBe(349.056);
    expect(Math.round(349.056 * 7 * 3)).toBe(7_330);
    // Practice 1: 12,000 / 1,500 = 8; backlog 12,000 x 1,800 = 21,600,000; capacity 12,000 + 6,000 = 18,000; / 1,500 = 12.
    expect(keepUp(12_000, 1_500)).toBe(8);
    expect(backlog(12_000, 1_800)).toBe(21_600_000);
    expect(catchUp(12_000, 1_800, 1, 1_500)).toBe(12);
    render(<data.Size />);
    expect(cells(/Estimated, assuming 1,728,000,000 impressions a day/)).toEqual([
      ["Events a second, average", "20,200"],
      ["Events a second, peak", "60,600"],
      ["Bytes a second at the peak", "12.12 MB"],
      ["Partitions to keep up at the peak", "13"],
      ["Partitions to catch up after a 1 hour outage", "25"],
    ]);
  });

  // 0.3 x 60,000 = 18,000 and 0.3 x 600 = 180: 18,180 a second; 18,180 - 5,000 = 13,180; x 3,600 = 47,448,000; / 8 = 2,272.5.
  it("works out the hot ad and its split key", () => {
    expect(hotRate(0.3, 60_000, 600)).toBe(18_180);
    expect(lagGrowth(18_180, 5_000)).toBe(13_180);
    expect(lagGrowth(18_180, 5_000) * 3_600).toBe(47_448_000);
    expect(split(18_180, 8)).toBe(2_272.5);
    // 32 parts: 568.1 a second each; six on one subtask with its 1,326 of other ads: 4,734.4, under 5,000.
    expect(split(18_180, 32)).toBeCloseTo(568.1, 1);
    expect((60_600 - 18_180) / 32 + 6 * split(18_180, 32)).toBeLessThan(5_000);
  });

  // Window state 100,000 x 7 x 116 = 81,200,000 B; clicks 200 x 93,600 x 50 = 936,000,000; impressions 60,000 x 300 x 50 = 900,000,000;
  // total 81.2 + 936 + 900 = 1,917.2 MB; 1,917.2 / 100 = 19.2 s; 6,000 / 1,917.2 = 3.1; 10 times 19,172 MB = 191.7 s; 600 x 600 x 50 = 18 MB.
  it("works out the state, the checkpoint and the first limit", () => {
    expect(mb(windowState(100_000))).toBe(81.2);
    expect(mb(idState(200, 93_600))).toBe(936);
    expect(mb(idState(60_000, 300))).toBe(900);
    expect(mb(idState(600, 600))).toBe(18);
    expect(checkpointSeconds(1_917.2).toFixed(1)).toBe("19.2");
    expect(headroom(1_917.2).toFixed(1)).toBe("3.1");
    expect(checkpointSeconds(19_172).toFixed(1)).toBe("191.7");
    render(<data.State />);
    expect(cells(/100,000 active ads at the peak/)).toEqual([
      ["Window state: 100,000 ads, 7 windows each", "81.2 MB"],
      ["Click ids, kept 26 hours, 200 a second", "936 MB"],
      ["Impression ids, kept 5 minutes, 60,000 a second", "900 MB"],
      ["All state, over 32 subtasks", "1,917.2 MB"],
      ["A full checkpoint, against a 60 second interval", "19.2 s"],
    ]);
  });

  // 50,000 x 12 / 60 = 10,000; 100,000 x 12 / 60 = 20,000; at 10 s 5,000 and 10,000; 100,000 / 60 = 1,667; 20,000 / 1,667 = 12; 50,000 x 120 x 100 = 600 MB; x 1.5 = 900 MB;
  // 100,000 x 120 x 100 = 1.2 GB; 72,000,000 x 40 = 2.88 GB; / 5 = 0.576; x 365 = 210; 349.056 / 5 = 69.8; x 365 = 25.5 TB; x 400 = 28 TB.
  it("works out the writes and the storage", () => {
    expect(storeWrites(50_000, 5)).toBe(10_000);
    expect(storeWrites(100_000, 5)).toBe(20_000);
    expect(storeWrites(50_000, 10)).toBe(5_000);
    expect(storeWrites(100_000, 10)).toBe(10_000);
    expect(Math.round(storeWrites(100_000, 60))).toBe(1_667);
    expect(Math.round(20_000 / 1_667)).toBe(12);
    render(<data.Storage />);
    expect(cells(/50,000 active ads in an average minute/)).toEqual([
      ["Dashboard store, 120 minutes kept", "600 MB; 1.2 GB at the peak"],
      ["The same with the 180 minute expiry margin", "900 MB; 1.8 GB at the peak"],
      ["Dashboard store, written a day", "72,000,000 items, 7.2 GB"],
      ["Lake minute rows", "0.576 GB a day, 210 GB a year"],
      ["Raw events in the lake", "69.8 GB a day, 25.5 TB a year; 28 TB in 400 days"],
    ]);
  });

  // 20 x 3,005 = 60,100 (50 x 60 + 5 = 3,005); 1,745,280,000 x 16 = 27.9 GB; a17: 1,200,000 / 1,000 x 2.00 = 2,400.00; 14,000 x 0.40 = 5,600.00.
  it("works out the manifest checks, the bill of a17 and its adjustment", () => {
    expect(receiveMinutes).toBe(3_005);
    expect(comparisons(20, receiveMinutes)).toBe(60_100);
    expect(gb(1_745_280_000 * 16).toFixed(1)).toBe("27.9");
    expect(money(impressionAmount(1_200_000))).toBe("2,400.00");
    expect(money(clickAmount(14_000))).toBe("5,600.00");
    expect(money(impressionAmount(1_200_000) + clickAmount(14_000))).toBe("8,000.00");
    expect(money(clickAmount(150))).toBe("60.00");
    expect(money(impressionAmount(1_200_000) + clickAmount(14_150))).toBe("8,060.00");
    // 1,200,000 - 4,100 + 500 = 1,196,400, which is -0.30 percent.
    expect(liveTotal(1_200_000, 4_100, 500)).toBe(1_196_400);
    expect(gapPercent(1_200_000, 1_196_400)).toBe(-0.3);
    // Practice 2: 13 hours = 46,800 s; 150 x 46,800 = 7,020,000 ids; x 40 B = 280.8 MB. Practice 4: 3,450.00, 3,580.00, +130.00.
    expect((150 * 46_800 * 40) / 1_000_000).toBe(280.8);
    expect(800 * 1.5 + 9_000 * 0.25).toBe(3_450);
    expect(820 * 1.5 + 9_400 * 0.25).toBe(3_580);
    render(
      <>
        <data.Example />
        <data.Scale />
      </>,
    );
    expect(cells(/ad a17 on 14 March/)).toEqual([
      ["Impressions", "1,200,000", "2,400.00"],
      ["Clicks", "14,000", "5,600.00"],
      ["Version 1, the bill", "-", "8,000.00"],
      ["Version 2, 150 more clicks", "14,150 clicks", "+60.00 on the next invoice"],
    ]);
    // Ten times the events: 606,000; 606,000 / 5,000 = 121.2 -> 122; 2 x 606,000 / 5,000 = 242.4 -> 243; 81.2 + 10 x 1,836 = 18,441.2 MB; 184.4 s.
    expect(cells(/at 10 times the events/)).toEqual([
      ["Peak events a second", "60,600", "606,000"],
      ["Partitions to keep up", "13", "122"],
      ["Partitions to catch up after 1 hour", "25", "243"],
      ["All state", "1,917.2 MB", "18,441.2 MB"],
      ["A full checkpoint, 60 second interval", "19.2 s", "184.4 s"],
    ]);
  });

  // The stage in seven steps; the changed boxes carry the accent border, and the two variants share the first step.
  it("walks ad a17 in seven steps with the changed boxes in the accent border, and the stream variant breaks the bill", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const value = (id: string) => container.querySelector(`[data-value="${id}"]`)!.textContent;
    const lit = () => ["live", "bill", "day"].filter((id) => container.querySelector(`[data-box="${id}"]`)!.className.includes("border-accent"));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect([value("live"), value("bill"), value("day")]).toEqual(["-", "-", "-"]);
    expect(lit()).toEqual([]);
    next();
    expect(value("live")).toBe("10:20: 1,180 impressions, 13 clicks, provisional");
    expect(lit()).toEqual(["live", "bill", "day"]);
    next();
    expect(value("live")).toBe("13 clicks: the second copy has the same event id and is dropped");
    expect(lit()).toEqual(["live", "bill"]);
    next();
    expect(value("bill")).toBe("the late click is a raw row received within 24 hours: it will be billed");
    expect(lit()).toEqual(["live", "bill"]);
    next();
    next();
    expect(value("bill")).toBe("version 1: 1,200,000 impressions, 14,000 clicks, 8,000.00");
    expect(value("day")).toBe("final: version 1, with the snapshot id of the raw table");
    expect(lit()).toEqual(["bill", "day"]);
    next();
    // Replay: the collector's manifest had missed the 150 receipts, so the day closed final; it stays final until the nightly run restates it.
    expect(value("day")).toBe("still final: the nightly run finds the corrected manifest and 150 receipts, then restates");
    expect(value("bill")).toBe("version 1 is still 8,000.00 until the nightly run");
    next();
    expect(value("bill")).toBe("version 2: 14,150 clicks, 8,060.00. Invoiced 8,000.00: +60.00 on the next invoice");
    expect(value("day")).toBe("restated: version 2 is current, version 1 is kept, invoice 1 is not edited");
    expect(trace.steps).toHaveLength(7);
    expect(FRAMES.raw).toHaveLength(8);
    expect(FRAMES.stream).toHaveLength(8);
    // The same step 1 in both variants for the dashboard; only the bill and the day differ.
    expect(FRAMES.stream[1].frame.live).toBe(FRAMES.raw[1].frame.live);
    expect(FRAMES.stream[7].frame.bill).toBe("the bill stays 150 clicks short: no version, no adjustment");
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Stream count" })));
    expect(value("bill")).toBe("the bill stays 150 clicks short: no version, no adjustment");
    expect(value("day")).toBe("no version: a closed day cannot be restated");
    // A box keeps a fixed minimum height so Next does not move while stepping, and scrolls clear of the sticky bar.
    const box = container.querySelector('[data-box="live"]')!;
    expect(box.className).toContain("min-h-[5.5rem]");
    expect(box.className).toContain("sm:min-h-[4.5rem]");
    expect(box.className).toContain("scroll-mb-44");
    expect(box.className).toContain("sm:scroll-mb-34!");
    expect(box.className).toContain("scroll-mt-24");
    expect(box.className).toContain("lg:scroll-mt-0");
    expect(container.querySelector("[data-simulated]")!.textContent).toBe("simulated");
    // The toggle is named on screen, not only for a screen reader.
    expect(screen.getByText("Bill from").tagName).toBe("SPAN");
  });

  it("words each caption in one short line that says the event and not our outcome", () => {
    expect(CAPTIONS[2]).toBe("10:26:30. A click of 10:20:40 arrives: too late for the live count, kept in raw.");
    expect(CAPTIONS[3]).toBe("16 March 02:00. Our cutoff for events of 14 March passes; a stream count has none.");
    expect(CAPTIONS[5]).toBe("A collector corrects its manifest and replays 150 clicks received before 16 March 02:00.");
    expect(CAPTIONS[6]).toBe("Last, the replayed clicks reach the bill only when it is counted from the raw rows.");
    // Both variants share the captions, so none may claim a final day, a restatement or a +60.00 the Stream count boxes deny.
    for (const said of CAPTIONS) expect(said).not.toMatch(/\bfinal\b|restated|\+60\.00|^Peak\.|^Settled\./);
    expect(trace.phases.map((p) => p.label)).toEqual(["Live count", "Closing the day", "Correction"]);
    // MI-3: a caption is at most 90 characters, a box value at most 100, so each fits 3 lines on a phone.
    for (const said of CAPTIONS) expect(said.length, said).toBeLessThanOrEqual(90);
    for (const variant of [FRAMES.raw, FRAMES.stream]) for (const { frame } of variant) for (const said of Object.values(frame)) expect(said.length, said).toBeLessThanOrEqual(100);
  });

  it("gives the minute, the choices, the tables and the eight failures", () => {
    render(
      <>
        <data.Minute />
        <data.Choices />
        <data.PipelineTables />
        <data.BillingTables />
      </>,
    );
    const minute = cells(/window 10:20 of ad a17/);
    expect(minute.map((r) => r[0])).toEqual(["10:20:00", "10:21:10", "10:24:30", "10:26:10", "10:26:30"]);
    expect(minute[2][1]).toBe("a click of 10:20:40 arrives: the watermark is 10:24:20, so it counts and the window fires again");
    expect(minute[4][1]).toBe("a click of 10:20:40 arrives: dropped from the live count and sent to the side output");
    expect(cells(/How the dashboard and the bill are made/).map((r) => r[0])).toEqual(["One streaming path for both", "Stream for the dashboard, batch for the bill (ours)", "Batch only"]);
    expect(cells(/What the pipeline writes/)).toHaveLength(3);
    expect(cells(/What billing writes/).map((r) => r[0])).toEqual(["billing_minutes", "billing_day", "billing_counts", "late_unbilled", "invoice_lines"]);
    // At most four columns and short cells, so a row stacks at 390 px.
    for (const row of [...minute, ...cells(/How the dashboard and the bill are made/), ...cells(/What billing writes/)]) {
      expect(row.length).toBeLessThanOrEqual(4);
      for (const cell of row) expect(cell.length, cell).toBeLessThanOrEqual(110);
    }
    cleanup();
    const { container } = render(<data.Faults />);
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(8);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    // The repair names who resets the raw writer's offsets and says the billing task never does.
    expect(rows[4][2]).toContain("the platform on-call replays the raw writer from Kafka and resets its consumer offsets, and the billing task never resets offsets");
    expect(rows[5][2]).toContain("the invoice is not edited");
    expect(rows[3][2]).toContain("never silently final");
  });

  it("states each promise with its condition", () => {
    const text = plain();
    for (const said of [
      "the stream counts for the dashboard and is never the bill", "Hold first", "Handle 60,600 events a second at the peak", "In an interview, ask for the rates",
      "12.12, so 13", "218,160,000 events (60,600 x 3,600)", "24.24 consumers. We take 32 (ours)", "7,330 GB, about 7.3 TB", "116 bytes", "at most 7 windows", "3.1 times today's state", "191.7 seconds",
      "a twelfth of the writes", "firing every 10 seconds halves the writes, to 5,000 a second on average and 10,000 at the peak", "the 10 seconds leave about 4", "an expired item may be deleted at any time, typically within a few days", "7.2 GB for each day deletion lags", "still counting", "We keep raw events 400 days",
      "our reading: ids hash evenly; measure it", "18,180 in all", "47,448,000 events in an hour", "18,180 / 32 = 568", "every ad goes through it", "the earlier of the event time and the receive time", "billing_counts", "adding every firing would count the same clicks again",
      "Eight tables hold the day, and each has one writer", "a re-sent manifest replaces its row (ours)", "the 24 hour limit is a business rule and not a technical fact",
      "takes the record's own timestamp as event time by default", "Allowed lateness is 5 minutes (ours; the default is 0)", "the drop metric is one total for the operator",
      "does not go idle by itself when its parallelism is higher than the number of partitions", "two state descriptors", "table.exec.state.ttl", "not for deduplication",
      "it is a minimum and not an exact window", "6 minutes 10 seconds of event time", "counted twice live", "The bill's own deduplication depends on no window", "we pay 936 MB to keep the late count clean",
      "filtered with QUALIFY", "a provisional day is shown as not final, never as zero", "D plus 2 days at 02:00 UTC", "3,005 minutes", "60,100 comparisons", "a missing manifest is never zero",
      "a row received just before the cutoff has 30 minutes to land", "which is the safe direction", "51 hours after the day began", "externally managed Iceberg table that refreshes automatically",
      "A snapshot id does not keep the snapshot", "at least 7 days (ours; the default is 5)", "so we do not rely on it here", "in one transaction", "a failed statement leaves the transaction open until the whole is committed or rolled back",
      "a start inside a run is skipped", "never edited", "adjustment line", "-0.30 percent", "1,200,000 - 4,100 + 500 = 1,196,400", "more than 1 percent apart alerts (ours)",
      "never billed", "keeps a closed day closed", "the last 35 days", "the raw writer counts the rows it lands for a billing day older than 35 days", "who also resets the raw writer's consumer offsets",
      "The billing task never resets offsets", "The job owner rebuilds the dashboard store", "can miss records written to a new partition", "every 5 minutes by default", "The documentation does not say where a new partition starts reading",
      "the topic is the first thing to give", "only up to 1.32 times today's peak", "200,000 a second at the peak on a 5 second firing", "183.6 GB", "because the bill does it again",
      // An open day's older minutes have a source: the raw table, labelled provisional, then the billing tables once final.
      "counts the raw table ad_events_raw and labels the number provisional", "reads the minute from billing_minutes",
      "a DynamoDB partition is designed for at most 1,000 write units a second", "= 1,326 a second of other ads", "check the rates again",
      "The manifests live in Snowflake, beside the billing tables",
      "provisional, final, restated or accepted", "from days that are final, restated or accepted", "a day still provisional is left off and invoiced once it closes",
    ]) expect(text, said).toContain(said);
    // The seam is F4's idea for its lake table; this page has no such table, so it must not claim it.
    expect(text).not.toMatch(/through that page's seam|never corrected after the seam/);
    expect(page()).not.toContain("```");
    expect(page()).not.toMatch(/\bquiet|\breal\b|—|time left|remaining|countdown|Debezium|Druid|Pinot|ClickHouse/i);
    // At most 7 h2 including Practice (HI-4), Practice last.
    const h2 = page().match(/<h2 id="[^"]+">[^<]+<\/h2>/g)!;
    expect(h2).toHaveLength(7);
    expect(h2[6]).toContain("Practice");
    // The page names no command or query: setting and table names stay in text.
    expect(page()).not.toMatch(/<CodeCard|<[A-Za-z]*Sql /);
    for (const link of ["/concepts/kafka-partition-sizing/", "/concepts/realtime-analytics-serving/", "/questions/late-clickstream-events/", "/concepts/windows-and-stream-joins/", "/concepts/event-time-watermarks/", "/concepts/local-and-distributed-aggregation/", "/concepts/windowed-deduplication/", "/questions/exactly-once-kafka-to-warehouse/", "/concepts/streaming-into-iceberg/", "/concepts/skew-and-late-data-detection/", "/concepts/back-of-envelope-sizing/"]) expect(page(), link).toContain(`(${link})`);
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    for (const said of [
      "so a capacity of 18,000 and 18,000 / 1,500 = 12 partitions", "280.8 MB", "the cutoff is 6 June 13:00", "past the 12 hour limit and after the cutoff", "The adjustment is 3,580.00 - 3,450.00 = +130.00",
      "The watermark is 10:26:20", "is purged when the watermark reaches 10:26:00", "13 and 25 here, rounded up to 32 because the count cannot be reduced",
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
    expect(topic.nodes).toHaveLength(10);
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    // The collector is the only writer of the topic; the stream job of the dashboard table; the raw writer of the raw table; the billing task of the billing tables.
    expect(into("kafka")).toEqual(["collector"]);
    expect(into("dynamo")).toEqual(["job"]);
    expect(into("raw")).toEqual(["rawwriter"]);
    expect(into("bill")).toEqual(["billing"]);
    expect(into("sdk")).toEqual([]);
    expect(into("dash")).toEqual(["bill", "dynamo"]);
    const icon = (id: string) => topic.nodes.find((n) => n.id === id)!.icon;
    expect([icon("kafka"), icon("job"), icon("dynamo"), icon("raw"), icon("billing"), icon("bill")]).toEqual(["kafka", "flink", "dynamodb", "iceberg", "snowflake", "snowflake"]);
    expect(topic.tiers!.every((t) => t.nodes.length <= 3)).toBe(true);
  });

  it.each([false, true])("crosses no wire with another, narrow=%s", (narrow) => {
    const topic = arch[SLUG];
    const lines = placeTiers(topic, narrow).edges.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
    expect(lines.length).toBe(topic.edges.length);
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
