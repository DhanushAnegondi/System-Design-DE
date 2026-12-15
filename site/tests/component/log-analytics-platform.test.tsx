// J1 page parts against values worked out by hand from content/claims/j1.md. Nothing is run: the sizes are arithmetic from assumed
// inputs, the stage is a simulation of the sheet's example (service checkout, 14 March), and the tables are the sheet's.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/log-analytics-platform";
import * as data from "@/components/stages/log-analytics-platform/data";
import {
  averageFileBytes, backlogMb, catchUp, catchUpCapacity, clearSeconds, closeMinutes, comparisons, compressedGb, credits, fewestFiles, filesDay, keepUp, keptTb, lagGrowth, linesDay, mbPerSecond, month,
  mostFiles, othersPerPartition, perSecond, price, putCost, puts, round, seconds, spare, split, windowMb,
} from "@/components/stages/log-analytics-platform/rules";
import { CAPTIONS, FRAMES, trace } from "@/components/stages/log-analytics-platform/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "log-analytics-platform";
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

const PEAK = 3 * mbPerSecond(2_000_000_000_000);

describe("log analytics platform", () => {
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

  // 2e12 / 500 = 4e9 lines; / 86,400 = 46,296; 2e12 / 86,400 = 23.15 MB; x 3 = 69.44; 69.44 / 10 = 6.94 -> 7; backlog 69.44 x 3,600 = 250 GB;
  // capacity 2 x 69.44 = 138.9; / 10 = 13.9 -> 14; 24 x 10 = 240; spare 240 - 69.44 = 170.56; 12 hours 69.44 x 43,200 = 3.0 TB;
  // 3,000,000 / 170.56 = 17,589 s = 4.9 h if balanced; checkout's partition 3.47 + 2.7 = 6.2, 6.2 x 43,200 = 268 GB, 268,000 / 3.8 = 70,526 s = 19.6 h, so 31.6 h; Kafka 2 x 1 x 3 = 6 TB against 2 x 7 x 3 = 42 TB.
  it("works out the partitions from the rates", () => {
    expect(linesDay(2_000_000_000_000, 500)).toBe(4_000_000_000);
    expect(Math.round(perSecond(4_000_000_000))).toBe(46_296);
    expect(round(mbPerSecond(2_000_000_000_000), 2)).toBe(23.15);
    expect(round(PEAK, 2)).toBe(69.44);
    expect(Math.round(PEAK * (1_000_000 / 500) * 1)).toBe(138_889);
    expect(round(PEAK / 10, 2)).toBe(6.94);
    expect(keepUp(PEAK, 10)).toBe(7);
    expect(Math.round(backlogMb(PEAK, 3_600) / 1_000)).toBe(250);
    expect(round(catchUpCapacity(PEAK, 3_600, 3_600), 1)).toBe(138.9);
    expect(catchUp(PEAK, 3_600, 3_600, 10)).toBe(14);
    expect(round(spare(24, 10, PEAK), 2)).toBe(170.56);
    expect(Math.round(backlogMb(PEAK, 43_200) / 1_000_000)).toBe(3);
    expect(Math.round(clearSeconds(3_000_000, 170.56))).toBe(17_589);
    expect(round(17_589 / 3_600, 1)).toBe(4.9);
    expect(Math.round(6.2 * 43_200 / 1_000)).toBe(268);
    expect(Math.round(clearSeconds(268_000, 10 - 6.2))).toBe(70_526);
    expect(round(70_526 / 3_600, 1)).toBe(19.6);
    expect(round(12 + 19.6, 1)).toBe(31.6);
    expect(keptTb(2, 1, 3)).toBe(6);
    expect(keptTb(2, 7, 3)).toBe(42);
    expect(compressedGb(2_000_000_000_000, 5)).toBe(400);
    // Practice 1: 30 / 2.5 = 12; backlog 30 x 7,200 = 216,000; capacity 30 + 30 = 60; / 2.5 = 24.
    expect(keepUp(30, 2.5)).toBe(12);
    expect(backlogMb(30, 7_200)).toBe(216_000);
    expect(catchUp(30, 7_200, 7_200, 2.5)).toBe(24);
    render(<data.Size />);
    expect(cells(/Estimated, assuming 2 TB a day/)).toEqual([
      ["Lines a second, average", "46,296"],
      ["Bytes a second at the peak", "69.44 MB"],
      ["Partitions to keep up at the peak", "7"],
      ["Partitions to catch up after a 1 hour outage", "14"],
      ["Compressed in the lake", "400 GB a day, 36 TB in 90 days"],
    ]);
  });

  // 0.05 x 69.44 = 3.47; x 10 = 34.7; 34.7 - 10 = 24.7; x 3,600 = 88.9 -> 89 GB; / 8 = 4.3; 0.95 x 69.44 / 24 = 2.7; 4.3 + 2.7 = 7.0;
  // 34.7 / 4 = 8.7, + 2.7 = 11.4; 2 x 4.3 + 2.7 = 11.3; 2 x 3.47 = 6.94.
  it("works out the noisy service, the split key and the cap", () => {
    const largest = 0.05 * PEAK;
    expect(round(largest, 2)).toBe(3.47);
    const storm = 10 * largest;
    expect(round(storm, 1)).toBe(34.7);
    expect(round(lagGrowth(storm, 10), 1)).toBe(24.7);
    expect(Math.round((lagGrowth(storm, 10) * 3_600) / 1_000)).toBe(89);
    const part = round(split(storm, 8), 1);
    const others = round(othersPerPartition(0.05, PEAK, 24), 1);
    expect([part, others, round(part + others, 1)]).toEqual([4.3, 2.7, 7]);
    expect(round(round(split(storm, 4), 1) + others, 1)).toBe(11.4);
    expect(round(2 * part + others, 1)).toBe(11.3);
    expect(round(2 * largest, 2)).toBe(6.94);
    expect(24 * 400).toBe(9_600);
  });

  // (a) 24 x 1,440 = 34,560 files, 400 GB / 34,560 = 11.6 MB; (b) 400 x 1,440 = 576,000, 694,444 B; (d) 9,600 x 1,440 = 13,824,000, 28,935 B = 29 KB;
  // puts 576,000 + 3 x 1,440 = 580,320; x 0.005 / 1,000 = 2.90; x 30 = 87.05; 5 minutes 288 x 400 = 115,200, 116,064, 0.58.
  it("works out the files of each layout, the puts and the compaction", () => {
    expect(filesDay(24)).toBe(34_560);
    expect(round(averageFileBytes(400_000_000_000, 34_560) / 1_000_000, 1)).toBe(11.6);
    expect(filesDay(400)).toBe(576_000);
    expect(Math.round(averageFileBytes(400_000_000_000, 576_000))).toBe(694_444);
    expect(filesDay(9_600)).toBe(13_824_000);
    expect(Math.round(averageFileBytes(400_000_000_000, 13_824_000) / 1_000)).toBe(29);
    expect(puts(576_000, 1_440)).toBe(580_320);
    expect(round(putCost(580_320), 2)).toBe(2.9);
    expect(round(putCost(580_320) * 30, 2)).toBe(87.05);
    expect(288 * 400).toBe(115_200);
    expect(puts(115_200, 288)).toBe(116_064);
    expect(round(putCost(116_064), 2)).toBe(0.58);
    expect(round(averageFileBytes(400_000_000_000, 115_200) / 1_000_000, 1)).toBe(3.5);
    // 4e11 / 536,870,912 = 745.06 -> 746, at most 745.06 + 400 = 1,145; 90 days, a file never spans two days: 90 x 746 = 67,140 and 90 x 1,145 = 103,050; hour layout 745.06 + 24 -> 769.
    expect(fewestFiles(400_000_000_000, 536_870_912)).toBe(746);
    expect(mostFiles(400_000_000_000, 536_870_912, 400)).toBe(1_145);
    expect(90 * fewestFiles(400_000_000_000, 536_870_912)).toBe(67_140);
    expect(90 * mostFiles(400_000_000_000, 536_870_912, 400)).toBe(103_050);
    expect(mostFiles(400_000_000_000, 536_870_912, 24)).toBe(769);
    // Practice 2: 720 commits, 1,000 x 720 = 720,000 files, 208,333 B; at 10 minutes 144,000 files, 1,041,667 B.
    expect(Math.round(averageFileBytes(150_000_000_000, 1_000 * 720))).toBe(208_333);
    expect(Math.round(averageFileBytes(150_000_000_000, 1_000 * 144))).toBe(1_041_667);
    render(<data.Layouts />);
    expect(cells(/400 GB a day compressed, 24 sink tasks/)).toEqual([
      ["(a) hour only", "24", "34,560", "11.6 MB"],
      ["(b) day, service (ours)", "400", "576,000", "0.69 MB"],
      ["(c) hour, service", "400", "576,000", "0.69 MB"],
      ["(d) hour, service, by host", "9,600", "13,824,000", "29 KB"],
    ]);
  });

  // 400,000 MB x 0.05 x 15 / 1,440 = 208.3; x 0.86 = 179; / 200 = 0.9 s; layout (a) 4,166.7 x 0.86 = 3.6 GB, 18 s; trace_id 16 GB, 80 s, 112 GB, 560 s;
  // completeness 4,166.7 x 0.10 = 417 MB, 2.1 s; 3.0 / 3,600 = 0.00083; 36 TB / 1.6 = 22,500 s = 6.25 h, x 8 = 50 credits, 150.00;
  // 2.16 TB: 1,350 s, 3 credits, 9.00; X-Small 10,800 s = 3 h; one service 108 GB, 67.5 s, 0.15 credits, 0.45.
  it("works out the cost of a search and of a 90 day scan", () => {
    const service = windowMb(400, 0.05, 15);
    expect(Math.round(service)).toBe(208);
    expect(Math.round(service * 0.86)).toBe(179);
    expect(round(seconds(service * 0.86, 200), 1)).toBe(0.9);
    expect(round((windowMb(400, 1, 15) * 0.86) / 1_000, 1)).toBe(3.6);
    expect(Math.round(seconds(windowMb(400, 1, 15) * 0.86, 200))).toBe(18);
    expect(Math.round(windowMb(400, 1, 15) * 0.1)).toBe(417);
    expect(round(seconds(windowMb(400, 1, 15) * 0.1, 200), 1)).toBe(2.1);
    expect(round(credits(3, 1), 5)).toBe(0.00083);
    expect(round(credits(seconds(36_000_000, 1_600), 8), 2)).toBe(50);
    expect(price(50 * 3)).toBe("150.00");
    expect(round(credits(1_350, 8), 2)).toBe(3);
    expect(round(credits(10_800, 1), 2)).toBe(3);
    expect(round(credits(67.5, 8), 2)).toBe(0.15);
    expect(price(0.15 * 3)).toBe("0.45");
    // The check of 3 days: 3 x 400 x 0.10 = 120 GB, 600 s, 0.17 credits.
    expect(round(credits(seconds(120_000, 200), 1), 2)).toBe(0.17);
    render(
      <>
        <data.Reads />
        <data.Scans />
      </>,
    );
    expect(cells(/an X-Small that reads 200 MB a second/)).toEqual([
      ["checkout, last 15 minutes, words in message", "about 179 MB", "0.9 s"],
      ["the same without the service partition (time only)", "about 3.6 GB", "18 s"],
      ["one trace_id, all services, 24 hours", "16 GB", "80 s"],
      ["one trace_id, all services, 7 days", "112 GB", "560 s"],
      ["the completeness check for 15 minutes", "417 MB", "2.1 s"],
    ]);
    expect(cells(/36 TB over 90 days, a Large/)).toEqual([
      ["All columns, Large", "36 TB", "22,500 s (6.25 h)", "50 credits, 150.00"],
      ["Three columns, Large", "2.16 TB", "1,350 s", "3 credits, 9.00"],
      ["Three columns, X-Small", "2.16 TB", "10,800 s (3 h)", "3 credits, 9.00"],
      ["Three columns, one service, Large", "108 GB", "67.5 s", "0.15 credits, 0.45"],
    ]);
  });

  // Hot 30 x 400 = 12,000 GB x 0.023 = 276.00; warm 60 x 400 = 24,000 x 0.0125 = 300.00; all Standard 36,000 x 0.023 = 828.00; saved 252.00;
  // warm reads 2,160 x 60 / 90 = 1,440 GB x 0.01 = 14.40; 252 / 14.40 = 17.5; old objects 800 x 0.023 = 18.40; 400 x 0.0125 = 5.00 and 400 x 0.023 = 9.20.
  it("works out the storage, the warm tier and the three dates", () => {
    expect(price(month(12_000, 0.023))).toBe("276.00");
    expect(price(month(24_000, 0.0125))).toBe("300.00");
    expect(price(month(36_000, 0.023))).toBe("828.00");
    expect(round(2_160 * (60 / 90), 0)).toBe(1_440);
    expect(price(1_440 * 0.01)).toBe("14.40");
    expect(round(252 / 14.4, 1)).toBe(17.5);
    expect(price(800 * 0.023)).toBe("18.40");
    expect([price(400 * 0.0125), price(400 * 0.023)]).toEqual(["5.00", "9.20"]);
    // Practice 4: 720 GB, 450 s, 1 credit = 3.00; 240 GB x 0.01 = 2.40; 5.40.
    expect(30 * 400 * 0.06).toBe(720);
    expect(round(credits(seconds(720_000, 1_600), 8), 2) * 3 + 2.4).toBe(5.4);
    render(
      <>
        <data.Warm />
        <data.Dates />
      </>,
    );
    expect(cells(/0.023 a GB-month in Standard/)).toEqual([
      ["Days 1 to 30, Standard", "12,000 GB", "276.00"],
      ["Days 31 to 90, Standard-IA", "24,000 GB", "300.00"],
      ["All 90 days in Standard", "36,000 GB", "828.00"],
      ["Saved by the move", "-", "252.00"],
    ]);
    const dates = cells(/day 14 March of checkout/);
    expect(dates.map((r) => r[0])).toEqual(["14 March, 10:20", "14 March, 11:00", "15 March, about 07:40", "about 14 April", "13 June, 07:30"]);
    expect(dates[4][1]).toContain("the run of 16 June at the latest");
  });

  // Close: 24 x 60 + 7 x 60 + 5 = 1,865 minutes x 600 hosts = 1,119,000; 4e9 / (600 x 1,440) = 4,630; practice 5: 1,745 x 480 = 837,600.
  it("works out the comparisons that close a day", () => {
    expect(closeMinutes(7)).toBe(1_865);
    expect(comparisons(600, closeMinutes(7))).toBe(1_119_000);
    expect(Math.round(4_000_000_000 / (600 * 1_440))).toBe(4_630);
    expect(closeMinutes(5)).toBe(1_745);
    expect(comparisons(480, closeMinutes(5))).toBe(837_600);
    // The check starts at 07:30 and reads 120 GB at 200 MB a second, 600 s: 14 March 00:00 to 15 March 07:40 is 31.7 hours.
    expect(round(24 + 7.5 + 600 / 3_600, 1)).toBe(31.7);
  });

  // 10 times: 694.4 / 10 = 69.4 -> 70; 2 x 694.4 / 10 = 138.9 -> 139; 4,000 GB / 576,000 = 6.9 MB; 120,000 x 0.023 + 240,000 x 0.0125 = 5,760.00;
  // 21.6 TB: 13,500 s, 30 credits, 90.00; Kafka 60 TB; 0.95 x 694.4 / 139 = 4.7; 10 - 4.7 = 5.3; 34.7 / 5.3 = 6.5; 100 times: 695, 1,389, 4,167 copies,
  // 0.95 x 6,944 / 399 = 16.5, 347.2 / 10 = 35.
  it("works out the table at 10 and 100 times", () => {
    expect([keepUp(10 * PEAK, 10), catchUp(10 * PEAK, 3_600, 3_600, 10)]).toEqual([70, 139]);
    expect([keepUp(100 * PEAK, 10), catchUp(100 * PEAK, 3_600, 3_600, 10)]).toEqual([695, 1_389]);
    expect(round(averageFileBytes(4_000_000_000_000, 576_000) / 1_000_000, 1)).toBe(6.9);
    expect(price(10 * (month(12_000, 0.023) + month(24_000, 0.0125)))).toBe("5,760.00");
    expect(round(credits(seconds(21_600_000, 1_600), 8), 2)).toBe(30);
    expect(keptTb(20, 1, 3)).toBe(60);
    const other = round(othersPerPartition(0.05, 10 * PEAK, 139), 1);
    expect([other, round(10 - other, 1), round(round(0.05 * 10 * PEAK, 1) / round(10 - other, 1), 1)]).toEqual([4.7, 5.3, 6.5]);
    expect(1_389 * 3).toBe(4_167);
    expect(round((0.95 * 6_944) / 399, 1)).toBe(16.5);
    expect(Math.ceil(347.2 / 10)).toBe(35);
    expect(Math.ceil(4_167 / 1_000)).toBe(5);
    expect(400 * 6 * 90).toBe(216_000);
    render(<data.Scale />);
    expect(cells(/at 10 and 100 times the volume/)).toEqual([
      ["Peak bytes a second", "69.44 MB", "694.4 MB", "6.94 GB"],
      ["Partitions to keep up, to catch up after 1 hour", "7, 14", "70, 139", "695, 1,389"],
      ["Storage a month, hot and warm", "576.00", "5,760.00", "57,600.00"],
      ["A 90 day scan, three columns", "3 credits, 9.00", "30 credits, 90.00", "300 credits, 900.00"],
      ["Kafka at 24 hours, 3 copies", "6 TB", "60 TB", "600 TB"],
    ]);
  });

  // The stage in seven steps; the changed boxes carry the accent border, and the toggles change only what they own.
  it("walks 14 March in seven steps with the changed boxes in the accent border and both choices changing the text", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const value = (id: string) => container.querySelector(`[data-value="${id}"]`)!.textContent;
    const lit = () => ["files", "query", "keep"].filter((id) => container.querySelector(`[data-box="${id}"]`)!.className.includes("border-accent"));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    // Each choice is named for the reader, not only for a screen reader.
    expect(container.textContent).toContain("Warm tier");
    expect([value("files"), value("query"), value("keep")]).toEqual(["-", "-", "-"]);
    expect(lit()).toEqual([]);
    next();
    expect(value("files")).toBe("about 400 files of 0.69 MB land in each 60 second commit, about 576,000 files by midnight");
    expect(value("query")).toBe("checkout, last 15 minutes: about 179 MB read, 0.9 s, and 2.1 s more to find complete through");
    expect(lit()).toEqual(["files", "query", "keep"]);
    next();
    expect(lit()).toEqual(["files", "query", "keep"]);
    next();
    expect(value("keep")).toBe("final: all 1,119,000 host-minute counts match their heartbeats, with the snapshot id");
    expect(lit()).toEqual(["keep"]);
    next();
    expect(value("files")).toBe("compaction: 576,000 small files become about 746 to 1,145 of 512 MiB; the old ones wait for expiry");
    expect(lit()).toEqual(["files", "query"]);
    // The layout choice changes the files and the search of the same step, and the tier choice changes the day after the move.
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Hour only" })));
    expect(value("files")).toBe("compaction: 34,560 small files become about 746 to 769 of 512 MiB; the old ones wait for expiry");
    next();
    expect(value("keep")).toBe("about 14 April: 400 GB move to Standard-IA, 5.00 a month against 9.20; a scan pays 0.01 a GB");
    expect(value("query")).toBe("same table, same snapshot rules: only the storage class of the day's objects changed");
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Standard" })));
    expect(value("keep")).toBe("about 14 April: 400 GB stay in Standard, 9.20 a month, with no retrieval fee on a scan");
    expect(value("query")).toBe("same table, same snapshot rules: the day's objects stay in Standard, so nothing changed");
    next();
    next();
    expect(value("keep")).toBe("gone from storage: 14 March is nowhere in the table or the bucket");
    expect(lit()).toEqual(["files", "query", "keep"]);
    expect(trace.steps).toHaveLength(7);
    for (const key of Object.keys(FRAMES) as (keyof typeof FRAMES)[]) expect(FRAMES[key]).toHaveLength(8);
    // The time layout reads 20 times the bytes of the service layout in the same step.
    expect(FRAMES["time-ia"][1].frame.query).toContain("about 3.6 GB read, 18 s");
    expect(FRAMES["service-ia"][1].frame.keep).toBe(FRAMES["time-ia"][1].frame.keep);
    // The warm tier choice shows on the first screen too, not only at step 5.
    expect(FRAMES["service-ia"][1].frame.keep).toContain("Standard-IA after day 30");
    expect(FRAMES["service-std"][1].frame.keep).toContain("all of them in Standard");
    // A box keeps a fixed minimum height so Next does not move while stepping, and scrolls clear of the sticky bar.
    const box = container.querySelector('[data-box="files"]')!;
    expect(box.className).toContain("min-h-[5.5rem]");
    expect(box.className).toContain("sm:min-h-[4.5rem]");
    expect(box.className).toContain("scroll-mb-44");
    expect(box.className).toContain("sm:scroll-mb-34!");
    expect(box.className).toContain("scroll-mt-24");
    expect(box.className).toContain("lg:scroll-mt-0");
    expect(container.querySelector("[data-simulated]")!.textContent).toBe("simulated");
  });

  it("words each caption in one short line", () => {
    expect(CAPTIONS[3]).toBe("That night compaction swaps the small files; a query sees one set, never both.");
    expect(CAPTIONS[6]).toBe("By 16 June expiry frees the files, and 14 March is nowhere in storage.");
    expect(trace.phases.map((p) => p.label)).toEqual(["Landing", "Closing the day", "Keeping"]);
    // MI-3: a caption is at most 90 characters, a box value at most 100, so each fits 3 lines on a phone.
    for (const said of CAPTIONS) expect(said.length, said).toBeLessThanOrEqual(90);
    for (const variant of Object.values(FRAMES)) for (const { frame } of variant) for (const said of Object.values(frame)) expect(said.length, said).toBeLessThanOrEqual(100);
    // No countdown words (PA-2).
    for (const said of [...CAPTIONS, ...Object.values(FRAMES).flatMap((v) => v.flatMap(({ frame }) => Object.values(frame)))]) expect(said).not.toMatch(/time left|remaining|countdown/i);
  });

  it("gives the choices, the tables and the twelve failures", () => {
    render(
      <>
        <data.Choices />
        <data.LogTables />
      </>,
    );
    const choices = cells(/The choices of this page/);
    expect(choices.map((r) => r[0])).toEqual([
      "Key by service (ours), or by host",
      "Layout by day and service (ours), or by hour only",
      "Commit every 60 seconds (ours), or every 5 minutes",
      "Standard-IA after 30 days (ours), or Standard",
      "Standard warehouse for search (ours), or interactive",
    ]);
    const tables = cells(/What the platform writes/);
    expect(tables.map((r) => r[0])).toEqual(["app_logs", "log_day_status", "collector_roster", "day_decisions"]);
    expect(tables[1][2]).toBe("the maintenance job");
    // At most four columns, five rows and short cells, so a row stacks at 390 px.
    for (const row of [...choices, ...tables]) {
      expect(row.length).toBeLessThanOrEqual(4);
      for (const cell of row) expect(cell.length, cell).toBeLessThanOrEqual(110);
    }
    expect(choices.length).toBeLessThanOrEqual(5);
    cleanup();
    const { container } = render(<data.Faults />);
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(12);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    // A missing heartbeat is never silently final, and a longer outage than the retention loses records.
    expect(rows[11][2]).toContain("never final");
    expect(rows[4][2]).toContain("a gap longer than the 24 hour retention loses records");
    expect(rows[1][1]).toContain("platform on-call");
  });

  it("states each promise with its condition", () => {
    const text = plain();
    for (const said of [
      "a search answers as of one snapshot and says how far it is complete", "Hold first", "never read a missing minute as zero", "About 2 TB a day, 3 times that at the peak",
      "69.44 / 10 = 6.94, so 7", "That is a floor for a keyed topic", "69.44 x 3,600 = 250 GB", "138.9 / 10 = 13.9, so 14", "We take 24 (ours)", "240 - 69.44 = 170.56", "3,000,000 / 170.56 = 17,589 seconds, 4.9 hours, only if every partition carries the same bytes", "268,000 / 3.8 = 70,526 seconds, 19.6 hours", "about 31.6 hours from the start of the outage",
      "2 x 1 x 3 = 6 TB", "2 x 7 x 3 = 42 TB", "We promise recovery from an outage of up to 12 hours (ours", "We key the topic by service (ours)", "89 GB in an hour", "they cannot lend",
      "about 2 x 3.47 = 6.94 MB a second", "4.3 + 2.7 = 7.0", "8.7 + 2.7 = 11.4", "2 x 4.3 + 2.7 = 11.3", "up to 24 x 400 = 9,600 files a commit instead of 400",
      "never read a missing minute as zero", "A collector that re-reads from an older position makes copies with new ids that nothing here detects", "which is the safe direction",
      "a log line is evidence", "we leave it off because the collector sends the same fields every time", "60 + 30 = 90 seconds", "exactly-once delivery for the records it reads",
      "does not remove a line the collector sent twice", "Snowflake's Iceberg page says the bucket transform impacts the performance", "at least one file for each partition its rows fall in (our reading of the specification)",
      "so a day has about these counts", "580,320 / 1,000 x 0.005 = 2.90 a day, 87.05 a month", "5 + 0.5 = 5.5 minutes", "which is not one of the job's nightly steps here", "745.06, so 746 files", "745.06 + 400 = 1,145",
      "about 67,140 to 103,050 files", "The target is not a hard limit", "512 MiB, 536,870,912 bytes", "any file under 75 percent of the target is considered for rewriting regardless of other criteria", "2 x 400 = 800 GB extra for 2 days",
      "so a kept file may hold no match", "Partitions scanned against Partitions total", "400 GB x 0.05 x 15 / 1,440 = 208 MB", "assumes Snowflake reads only the referenced columns", "so check bytes_scanned",
      "which is 20 times more (1 / 0.05)", "3.0 / 3,600 = 0.00083 credits", "10 hours a day is 10 credits, 30.00 a day at 3.00 a credit", "which is our assumption", "does not shrink the bytes read unless the files are ordered by level",
      "Its queries are limited to 5 seconds", "rerun on the fallback warehouse you set", "stays up at least an hour", "2,160 x 60 / 90 = 1,440 GB", "252 / 14.40 = 17.5, so 18 such scans a month", "800 x 0.023 = 18.40",
      "metadata-only delete", "older than 2 days (ours; the default is 5)", "the run of D + 94 at the latest", "Expired snapshots cannot be time travelled to", "no long-lived tag", "the external catalog controls snapshot expiration",
      "Our log bucket is not versioned (ours)", "never a mixture", "can answer from different snapshots", "no rows after T means not yet", "T counts read minutes, not ts", "surely complete only once T is 6 hours past its end", "400 GB x 0.10 x 15 / 1,440 = 417 MB", "1,865 minutes", "1,119,000 comparisons",
      "4,630 lines", "is set accepted, with its gap","120,000 / 200 = 600 s", "0.17 credits", "31.7 hours after the day began", "a stuck commit raises no error",
      "A final day whose counts no longer match goes back to provisional", "the loser retries on the new base when validation allows", "so a few small files may stay", "it must fail, and the job reruns it",
      "each safe to run again", "leaves the data deleted but still on storage until the next run", "unreferenced files that the orphan step removes, never rows", "so a start inside a run waits",
      "the expiry age (2 days) must exceed the longest allowed query (3 hours)", "so there is nothing to reset", "We keep duplicates in the table and remove them at read", "who stops the connector, rewinds its consumer group and restarts it",
      "the group's instances must be inactive before a reset", "so these steps are untested here and are rehearsed before they are relied on", "694.4 / 10 = 69.4, so 70 partitions", "2 x 694.4 / 10 = 138.9, so 139",
      "now 4,000 GB / 576,000 = 6.9 MB each", "34.7 / 5.3 = 6.5, at least 7 parts", "1,389 x 3 = 4,167 partition copies", "the partition count asks for at least 5 such brokers", "6.94 x 3 = 20.8 GB a second", "Each line and each notice is counted once by its line_id", "0.95 x 6,944 / 399 = 16.5 MB a second",
      "347.2 / 10 = 35 parts", "at least 1,389 keys are needed", "216,000 rows for 90 days", "Precompute when the same count is asked every day",
    ]) expect(text, said).toContain(said);
    expect(page()).not.toContain("```");
    // The partition method is on ad click aggregation: this page links it and does not repeat its opening sentence.
    expect(page()).not.toContain("A topic's partition count limits how many consumers");
    expect(text).not.toMatch(/\bquiet|\breal\b|—|time left|remaining|countdown|Debezium|Elasticsearch|OpenSearch|ClickHouse|Druid|Pinot|Splunk/i);
    // At most 7 h2 including Practice (HI-4), Practice last.
    const h2 = page().match(/<h2 id="[^"]+">[^<]+<\/h2>/g)!;
    expect(h2).toHaveLength(7);
    expect(h2[6]).toContain("Practice");
    // The page names no command or query block: setting and table names stay in text.
    expect(page()).not.toMatch(/<CodeCard|<[A-Za-z]*Sql /);
    for (const link of [
      "/concepts/kafka-partition-sizing/", "/questions/ad-click-aggregation/", "/concepts/back-of-envelope-sizing/", "/concepts/streaming-into-iceberg/", "/concepts/small-files-and-compaction/",
      "/concepts/partitioning-and-bucketing/", "/concepts/sorting-and-metadata-pruning/", "/concepts/query-engines-over-the-lake/", "/concepts/warehouse-storage-pruning/", "/concepts/realtime-analytics-serving/",
      "/concepts/events-and-semi-structured-data/", "/concepts/governance-access-retention/", "/questions/late-clickstream-events/", "/concepts/streaming-monitoring/", "/concepts/skew-and-late-data-detection/",
    ]) expect(page(), link).toContain(`(${link})`);
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    for (const said of [
      "so a capacity of 60, and 60 / 2.5 = 24 partitions", "208,333 bytes, 208 KB", "about 1.04 MB", "gone from queries in the run that starts at 03:00 on D + 61", "at the latest in the run on D + 63",
      "The total is 5.40", "1,745 x 480 = 837,600 comparisons", "150 lines are missing", "7 and 14 here, rounded up to 24",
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
    expect(topic.nodes).toHaveLength(9);
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    // The collector is the only writer of the topic; the sink and the job write the table; the sink commits through the catalog.
    expect(into("kafka")).toEqual(["collector"]);
    expect(into("sink")).toEqual(["kafka"]);
    expect(into("table")).toEqual(["job", "sink"]);
    expect(into("catalog")).toEqual(["sink"]);
    expect(into("services")).toEqual([]);
    expect(into("job")).toEqual([]);
    expect(into("warehouses")).toEqual(["table"]);
    expect(into("api")).toEqual(["warehouses"]);
    const icon = (id: string) => topic.nodes.find((n) => n.id === id)!.icon;
    expect([icon("kafka"), icon("table"), icon("catalog"), icon("job"), icon("warehouses"), icon("api")]).toEqual(["kafka", "iceberg", "glue", "spark", "snowflake", "api"]);
    expect(topic.tiers!.every((t) => t.nodes.length <= 3)).toBe(true);
    expect(topic.nodes.every((n) => !/real-time|Debezium/i.test(n.job))).toBe(true);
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
