// J2 page parts against values worked out by hand from content/claims/j2.md. Nothing is run: every volume, time and price is arithmetic from
// assumed inputs, the stage is a simulation of the sheet's example, and the tables are its tables.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/warehouse-migration-cutover";
import * as data from "@/components/stages/warehouse-migration-cutover/data";
import {
  bytesOf, coldRollback, credits, dayInSession, divide, dualRunCost, endsAt, fileMb, historyCredits, limitAt, nightCost, nightCredits, nightlyCompareRows, orderRows, readSeconds,
  scaleNight, storageGbMonth, warmCompareCost, warmInstanceCost, warmNights, weeklyCompareRows, wholeCost,
} from "@/components/stages/warehouse-migration-cutover/rules";
import { BOXES, CAPTIONS, FRAMES, trace, VARIANTS } from "@/components/stages/warehouse-migration-cutover/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { switchBoard } from "@/content/arch/warehouse-migration-cutover";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "warehouse-migration-cutover";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/questions/${SLUG}.mdx`);
const plain = () => page().replace(/<Cite [^>]*\/>/g, "").replace(/[`*]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
const cells = (name: RegExp) =>
  [...screen.getByRole("table", { name }).querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));

describe("warehouse migration cutover", () => {
  it("is registered as a 30 minute docs question that cites only listed cards, in the body and in deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(30);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(20);
    for (const id of used) expect(entry.cards, id).toContain(id);
    const onBoard = arch[SLUG].nodes.flatMap((n) => n.cards ?? []);
    for (const id of entry.cards) expect([...used, ...onBoard, ...DEEP_DIVE[SLUG].map(([card]) => card)], id).toContain(id);
    expect(DEEP_DIVE[SLUG].length).toBeGreaterThan(3);
    expect(DEEP_DIVE[SLUG].length).toBeLessThanOrEqual(10);
    for (const [id] of DEEP_DIVE[SLUG]) expect(entry.cards, id).toContain(id);
  });

  // 500,000 x 730 = 365,000,000; x 120 = 43,800,000,000; 500,000 x 120 = 60,000,000; 60 / 24 = 2.5 MB; 43.8 / 5 = 8.76 GB.
  it("works out the sizes", () => {
    expect(orderRows(500_000, 730)).toBe(365_000_000);
    expect(bytesOf(365_000_000, 120)).toBe(43_800_000_000);
    expect(bytesOf(500_000, 120)).toBe(60_000_000);
    expect(fileMb(60_000_000, 24)).toBe(2.5);
    expect(43_800_000_000 / 5 / 1e9).toBeCloseTo(8.76, 5);
    expect(730 * 20).toBe(14_600);
    expect(6 - 2.5).toBe(3.5);
  });

  // 1 x 11 / 60 = 0.1833; 4 x 26 / 60 = 1.7333; 1 x 6 / 60 = 0.1; sum 2.0167; x 3.00 = 6.05; x 38 = 229.90; (8 + 16) = 24 credits, 72.00;
  // 8.76 / 1,000 x 23 = 0.20; 40 / 30 x 900 = 1,200; 40 x 0.1 x 3 = 12; 229.90 + 72 + 1,200 + 12 = 1,513.90; 1,200 / 1,513.90 = 79.3 percent.
  it("works out the cost of a night and of the whole migration", () => {
    expect([credits(1, 10), credits(4, 25), credits(1, 5)]).toEqual([expect.closeTo(0.1833, 4), expect.closeTo(1.7333, 4), expect.closeTo(0.1, 6)]);
    expect(nightCredits()).toBeCloseTo(2.0167, 4);
    expect(nightCost()).toBe(6.05);
    expect(dualRunCost(38)).toBe(229.9);
    expect(historyCredits()).toBe(24);
    expect(historyCredits() * 3).toBe(72);
    expect(storageGbMonth(8.76, 23)).toBeCloseTo(0.2015, 3);
    expect(warmInstanceCost(40, 900)).toBe(1_200);
    expect(warmCompareCost(40)).toBe(12);
    expect(wholeCost(229.9, 72, 1_200, 12)).toBe(1_513.9);
    expect(Math.round((1_200 / 1_513.9) * 1000) / 10).toBe(79.3);
    // Practice 1: 0.15 + 2.1333 + 0.0833 = 2.3667 credits; x 30 = 71.0; x 3.00 = 213.00.
    const practice = credits(1, 8) + credits(8, 15) + credits(1, 4);
    expect(practice).toBeCloseTo(2.3667, 4);
    expect(practice * 30).toBeCloseTo(71, 5);
    expect(practice * 30 * 3).toBeCloseTo(213, 4);
  });

  // 8 x 500,000 + 160 + 2,000,000 = 6,000,160 rows at 100,000 a second = 60 s; 365,000,000 + 14,600 + 2,000,000 = 367,014,600 = 3,670 s = 1.02 h = 61.2 minutes.
  it("works out what the compare reads and how long it takes", () => {
    expect(nightlyCompareRows(8, 500_000, 160, 2_000_000)).toBe(6_000_160);
    expect(readSeconds(6_000_160, 100_000)).toBeCloseTo(60, 1);
    const week = weeklyCompareRows(365_000_000, 14_600, 2_000_000);
    expect(week).toBe(367_014_600);
    expect(Math.round(readSeconds(week, 100_000))).toBe(3_670);
    expect(readSeconds(week, 100_000) / 3_600).toBeCloseTo(1.02, 2);
    expect(Math.round((readSeconds(week, 100_000) / 60) * 10) / 10).toBe(61.2);
    // The history export: 365,000,000 / 100,000 = 3,650 s = 1.01 h; 8,760 MB / 200 = 43.8, so 44 files.
    expect(readSeconds(365_000_000, 100_000)).toBe(3_650);
    expect(Math.round((3_650 / 3_600) * 100) / 100).toBe(1.01);
    expect(Math.ceil(8_760 / 200)).toBe(44);
  });

  // 31 + 7 = 38 nights to the gate; 31 + 7 + 2 = 40 warm; 52 - 40 = 12 batches x 90 = 1,080 minutes = 18 h; 3 + 18 = 21; + 1.5 = 22.5; 08:00 + 22.5 h = 06:30; a full compare of 1.02 h makes 22 and 23.5, ending 07:31.
  it("works out the warm period and a rollback from cold", () => {
    expect(31 + 7).toBe(38);
    expect(warmNights(31, 7, 2)).toBe(40);
    expect(coldRollback(3, 52 - 40, 90)).toEqual({ replay: 18, hours: 21, withNext: 22.5 });
    expect(endsAt(8 + 3, 18)).toBe("05:00");
    expect(endsAt(8, 22.5)).toBe("06:30");
    expect([Math.round(21 + 1.02), Math.round((22.5 + 1.02) * 2) / 2]).toEqual([22, 23.5]);
    expect(Math.round(1.02 * 60)).toBe(61);
  });

  // 120 / 90 = 1.33; 90 + 61.2 = 151.2; 300 / 151.2 = 1.98; 300 / 90 = 3.33; 90 x 10 = 900 minutes = 15 h; 2.0167 x 10 = 20.17; x 3.00 = 60.50.
  // 100 times the history: 36,500,000,000 rows, 365,000 s, 101.4 h, 25.3 h with 4 readers, 7.2 of 3.5 h, 876 GB, 4,380 files, 5 loads.
  it("works out the limits at 10 and 100 times", () => {
    expect(limitAt(120, 90)).toBeCloseTo(1.33, 2);
    expect(90 + 61.2).toBeCloseTo(151.2, 5);
    expect(limitAt(300, 151.2)).toBeCloseTo(1.98, 2);
    expect(limitAt(300, 90)).toBeCloseTo(3.33, 2);
    expect(90 * 10 / 60).toBe(15);
    expect(scaleNight(10)).toEqual({ credits: 20.17, cost: 60.5 });
    const rows = 365_000_000 * 100;
    expect(rows).toBe(36_500_000_000);
    const seconds = readSeconds(rows, 100_000);
    expect(seconds).toBe(365_000);
    expect(Math.round((seconds / 3_600) * 10) / 10).toBe(101.4);
    expect(Math.floor((seconds / 3_600 / 4) * 10) / 10).toBe(25.3);
    expect(Math.round((seconds / 3_600 / 4 / 3.5) * 10) / 10).toBe(7.2);
    expect([bytesOf(rows, 120) / 1e9, bytesOf(rows, 120) / 5 / 1e9, bytesOf(rows, 120) / 5 / 1e6 / 200, Math.ceil(bytesOf(rows, 120) / 5 / 1e6 / 200 / 1000)]).toEqual([4_380, 876, 4_380, 5]);
  });

  // 2,503 / 7: PostgreSQL 357, Snowflake 357.571429. 03:00 UTC on the 10th, 8 hours behind: the 9th.
  it("works out the division and the day cut", () => {
    expect(divide(2_503, 7)).toEqual({ postgres: 357, snowflake: 357.571429 });
    expect(dayInSession(10, 3, 0)).toBe(10);
    expect(dayInSession(10, 3, 8)).toBe(9);
    // 41,309,800 - 4,500 = 41,305,300.
    expect(41_309_800 - 4_500).toBe(41_305_300);
  });

  it("gives the size and cost tables the values of the sheet", () => {
    render(
      <>
        <data.Sizes />
        <data.Cost />
        <data.Whole />
      </>,
    );
    expect(cells(/Estimated, assuming 500,000 orders a day/)).toEqual([
      ["Order rows", "500,000 x 730", "365,000,000"],
      ["Bytes of orders", "365,000,000 x 120", "43,800,000,000 B, 43.8 GB"],
      ["One day", "500,000 x 120", "60,000,000 B, 60 MB"],
      ["One hourly file", "60 MB / 24", "2.5 MB"],
      ["In Snowflake, compressed", "43.8 GB / 5", "8.76 GB"],
    ]);
    expect(cells(/each run billed one minute more/).map((r) => [r[1], r[2]])).toEqual([
      ["1 x (10 + 1) / 60", "0.1833"],
      ["4 x (25 + 1) / 60", "1.7333"],
      ["1 x (5 + 1) / 60", "0.1"],
      ["0.1833 + 1.7333 + 0.1", "2.0167"],
      ["2.0167 x 3.00", "6.05"],
    ]);
    expect(cells(/38 dual-run nights/).map((r) => [r[0], r[2]])).toEqual([
      ["Dual-run", "229.90"],
      ["History, Large for 1 hour and 2", "72.00"],
      ["Old instance, kept warm", "1,200.00"],
      ["Compare while warm", "12.00"],
      ["Extra for the migration", "1,513.90"],
    ]);
  });

  it("gives the other tables at most five rows and four columns of short cells", () => {
    render(
      <>
        <data.Ladder />
        <data.States />
        <data.Tables />
        <data.Choices />
        <data.Limits />
      </>,
    );
    const all = [/What the compare reads/, /state of one day/, /control table holds/, /Four ways to move/, /times at which each limit first fails/].map(cells);
    for (const table of all) {
      expect(table.length).toBeGreaterThan(0);
      expect(table.length).toBeLessThanOrEqual(5);
      for (const row of table) {
        expect(row.length).toBeLessThanOrEqual(4);
        for (const cell of row) expect(cell.length, cell).toBeLessThanOrEqual(110);
      }
    }
    expect(all[1].map((r) => r[0])).toEqual(["provisional", "matched", "mismatch", "accepted", "unpaired"]);
    expect(all[2].map((r) => r[0])).toEqual(["serving_source", "cutover_log", "accepted_differences", "recon", "cutover_signoff"]);
    expect(all[2].filter((r) => r[2] === "cutover tool").map((r) => r[0])).toEqual(["serving_source", "cutover_log", "accepted_differences", "cutover_signoff"]);
    expect(all[3].map((r) => r[0])[0]).toBe("Dual-run with a gate (ours)");
    expect(all[4].map((r) => [r[1], r[2]])).toEqual([["120 / 90", "1.33 times"], ["300 / (90 + 61.2)", "1.98 times"], ["300 / 90", "3.33 times"], ["25.3 / 3.5", "7.2, so 8 nights"]]);
  });

  it("gives each of the eleven failures a way to notice and repair it", () => {
    const { container } = render(<data.Faults />);
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(11);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    expect(rows[0][2]).toContain("7 nights");
    expect(rows[10][1]).toContain("older than the new side's");
  });

  // Eight steps; the changed boxes carry the accent border, and each choice changes several steps, or shows itself on step 1.
  it("walks eight steps with the changed boxes in the accent border, in every choice", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const value = (id: string) => container.querySelector(`[data-value="${id}"]`)!.textContent;
    const lit = () => BOXES.map((b) => b.id).filter((id) => container.querySelector(`[data-box="${id}"]`)!.className.includes("border-accent"));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    const back = () => fireEvent.click(screen.getByRole("button", { name: "back" }));
    expect(BOXES.map((b) => b.id).map(value)).toEqual(["-", "-", "-", "-", "-"]);
    expect(lit()).toEqual([]);
    next();
    expect([value("batch"), value("readers"), lit()]).toEqual(["b-0308 closed at 00:30 on 9 March: 24 hourly files, manifest last; both sides read it", "the pointer says postgres: dashboards read the old side", ["batch", "readers"]]);
    next();
    expect([value("old"), value("new"), lit()]).toEqual(["rebuilds 1 to 8 March: the refund of A-100234 makes (3 Mar, north) 41,305,300 cents", "first draft reads 3 batches: the refund row is missing, 41,309,800 cents", ["old", "new"]]);
    next();
    expect([value("compare"), lit()]).toEqual(["03:00: 24,310 orders on both sides, sums 4,500 cents apart; the keyed diff names A-100234: mismatch", ["compare"]]);
    next();
    expect(value("compare")).toBe("03:00 on 10 March, b-0309: both sides 41,305,300; 3 March is provisional");
    next();
    expect(value("compare")).toBe("03:00 on 11 March, after b-0310, the last batch that can change 3 March: matched");
    next();
    // The cutover moves every box that held March words: the batch, the new side and the compare now say 8 April, and the gate held.
    expect([value("readers"), value("old"), value("batch"), value("new"), value("compare"), lit()]).toEqual([
      "03:10 on 8 April: one guarded UPDATE moves the pointer to snowflake; readers follow within a minute",
      "keeps running every night: warm for 40 nights",
      "b-0407 closed at 00:30 on 8 April; both sides read it",
      "built b-0407 and published it by one swap",
      "03:00 on 8 April, b-0407: 31 March settles as matched; 14 clean nights: the gate holds",
      ["batch", "old", "new", "compare", "readers"],
    ]);
    next();
    next();
    expect([value("readers"), value("old"), value("new")]).toEqual(["one UPDATE sets the pointer back to postgres: readers are on the old side within a minute", "serves again; nothing on the new side is reset", "keeps running and publishing every night"]);
    // The cold old side shows itself on step 1 and changes steps 6, 7 and 8, and its rollback is hours.
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Cold old side" })));
    expect(lit()).toEqual(["old", "new", "readers"]);
    expect([value("readers"), value("old")]).toEqual(["stay on the new side about 22 hours (23.5 if the replay passes 00:30), then one UPDATE", "restore 3 hours, then replay 12 batches in 18 hours, then compare with the new side"]);
    for (let i = 0; i < 8; i++) back();
    next();
    expect(value("old")).toBe("will be stopped 40 nights after the cutover, with a dump kept");
    for (let i = 0; i < 6; i++) next();
    expect([value("compare"), value("old")]).toEqual(["night 52: finance reports a number nobody can explain; no compare runs on a stopped old side", "cold: a dump is kept and the side is 12 batches behind"]);
    // Each reads the source: the choice shows on step 1, changes the steps up to the cutover, and the pointer never moves.
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Source reads" })));
    for (let i = 0; i < 8; i++) back();
    next();
    expect(value("batch")).toBe("no shared batch: each side reads the shop's database itself, at its own time");
    for (let i = 0; i < 7; i++) next();
    expect([value("readers"), value("old"), value("new"), lit()]).toEqual(["nothing to go back from: the readers never left the old side", "no evidence for either side", "to find the fault, every night's differences must first be explained order by order", ["readers"]]);
    expect(trace.steps).toHaveLength(8);
    for (const variant of VARIANTS) expect(FRAMES[variant.value]).toHaveLength(9);
    const box = container.querySelector('[data-box="batch"]')!;
    for (const cls of ["min-h-[5.5rem]", "sm:min-h-[4.5rem]", "scroll-mb-48", "sm:scroll-mb-34!", "lg:scroll-mt-0"]) expect(box.className).toContain(cls);
  });

  it("offers three choices, each shown on step 1 and changing at least three steps", () => {
    expect(VARIANTS.map((v) => v.label)).toEqual(["Our design", "Cold old side", "Source reads"]);
    expect(CAPTIONS[2]).toBe("At 03:00 the compare reads each side once and checks the night.");
    expect(trace.phases.map((p) => p.label)).toEqual(["Dual-run", "Cutover", "Rollback"]);
    expect(CAPTIONS).toHaveLength(8);
    for (const said of CAPTIONS) expect(said.length, said).toBeLessThanOrEqual(90);
    for (const frames of Object.values(FRAMES)) for (const { frame } of frames) for (const said of Object.values(frame)) expect(said.length, said).toBeLessThanOrEqual(100);
    for (const variant of ["cold", "source"] as const) {
      // A step counts only when a box that is lit in either choice says something else there: a box that keeps its words does not count again.
      const differing = FRAMES.design.filter(({ frame, focus }, i) => {
        const other = FRAMES[variant][i];
        return i > 0 && [...new Set([...focus, ...other.focus])].some((id) => frame[id] !== other.frame[id]);
      });
      expect(differing.length, variant).toBeGreaterThanOrEqual(3);
      expect(FRAMES[variant][1].frame, variant).not.toEqual(FRAMES.design[1].frame);
    }
  });

  it("states each promise with its condition, names the settings, and shows no code or version", () => {
    const text = plain();
    for (const said of [
      "both sides read one closed batch", "6.05", "1,513.90", "79.3 percent", "6,000,160 rows", "367,014,600 rows", "3,670 s or 1.02 hours",
      "41,309,800", "41,305,300", "24,310 orders on both sides", "A-100234", "stays provisional until the batch of 10 March", "31 + 7 = 38 nights", "31 + 7 + 2 = 40",
      "52 - 40 = 12", "12 x 90 = 1,080 minutes, 18 hours", "3 + 18 = 21 hours", "21 + 1.5 = 22.5 hours", "about 22 or 23.5 hours in all", "never changes the pointer a second time", "the two rows commit together or not at all", "two orders of one group whose values are swapped leave every total equal", "A batch id alone is not enough", "for at most those 5 minutes",
      "with a WHERE on the old source and on the version the tool read", "357.571429", "tolerance 0", "past 120 / 90 = 1.33 times", "300 / 151.2 = 1.98 times",
      "300 / 90 = 3.33 times", "20.17 credits, 60.50 a night", "36,500,000,000 rows", "101.4 / 4 = 25.3 hours", "at least 8 nights",
      "on the new side is reset", "never flip onto an old side that is behind", "2 hours 50 minutes before the readers",
      "no compare can run because the old side is stopped", "From then no compare runs, so two triggers remain",
    ]) {
      expect(text, said).toContain(said);
    }
    expect(page()).not.toContain("```");
    expect(text).not.toMatch(/\bquiet|\breal\b|—|time left|remaining|countdown|Debezium/i);
    expect(text).not.toMatch(/PostgreSQL \d|Postgres \d|\bpg\d\d|PostgreSQL version/);
    // HI-4: at most 7 h2. The scale section is an h3 of the cutover section.
    const h2 = page().match(/<h2 id="[^"]+">[^<]+<\/h2>/g)!;
    expect(h2).toHaveLength(7);
    expect(h2[6]).toContain("Practice");
    expect(page()).not.toMatch(/<CodeCard|<[A-Za-z]*Sql /);
    expect(page()).not.toMatch(/\bSELECT \w|\bINSERT INTO|\bUPDATE \w+ SET|\bCOPY \w+ (TO|FROM)/);
  });

  it("links the six neighbours and never names Debezium outside a link address", () => {
    for (const link of [
      "/concepts/source-target-reconciliation/", "/concepts/versioned-view-swap/", "/questions/two-year-backfill/", "/concepts/batch-elt-warehouse/",
      "/concepts/pipeline-tests-write-audit-publish/", "/questions/idempotent-hourly-orders-load/", "/concepts/back-of-envelope-sizing/",
    ]) {
      expect(page(), link).toContain(`(${link})`);
    }
    expect(page().replaceAll("cdc-wal-debezium", "")).not.toMatch(/debezium/i);
    // A link that lost its text prints its bare route: "(/concepts/x/)" with no "]" before it.
    expect(page()).not.toMatch(/(^|[^\]])\(\/(concepts|questions)\//m);
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    for (const said of ["213.00", "357.571429", "19:00 on 9 January", "The pointer never changes twice, and never without its log row", "about 23.5 hours in all", "ends at 05:00 the next day", "to 06:30", "3 + 18 + 1.5 = 22.5 hours"]) expect(text, said).toContain(said);
    const answers = page().match(/Strong: [^\n]+/g)!;
    expect(answers).toHaveLength(5);
    for (const answer of answers) expect(answer).toMatch(/Strong: .+Weak: .+/);
  });

  it("opens on the idea board and offers the production board", () => {
    window.history.replaceState(null, "", "/?view=static");
    const { container } = render(<>{parts().top}</>);
    expect(container.textContent).toContain("Try it: press Next");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["One idea", "The switch", "In production"]);
    for (const [name, topic] of [["In production", arch[SLUG]], ["The switch", switchBoard]] as const) {
      const tab = screen.getByRole("tab", { name });
      act(() => void fireEvent.click(tab));
      const panel = document.getElementById(tab.getAttribute("aria-controls")!)!;
      expect(within(panel).getByTestId("board-wide").querySelectorAll("path[data-wire]").length, name).toBe(topic.edges.length);
    }
  });

  it("draws each writer of the sheet's board", () => {
    const topic = arch[SLUG];
    expect(archFaults(topic)).toEqual([]);
    expect(iconFaults(topic)).toEqual([]);
    expect(topic.nodes).toHaveLength(9);
    const into = (id: string) => topic.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    // The orders service alone writes the shop database with the cutover tool; the export job alone writes the batch files; each side's job writes its own store.
    expect(into("shopdb")).toEqual(["cutover", "orders"]);
    expect(into("files")).toEqual(["shopdb"]);
    expect(into("old")).toEqual(["files"]);
    expect(into("new")).toEqual(["files"]);
    expect(into("recon")).toEqual(["new", "old"]);
    // The API's reads are drawn on the switch board, and Airflow's starts are told in the jobs' node text.
    expect(into("api")).toEqual([]);
    expect(into("dash")).toEqual(["api"]);
    expect(into("orders")).toEqual([]);
    expect(topic.nodes.find((n) => n.id === "new")!.icon).toBe("snowflake");
    expect(topic.nodes.find((n) => n.id === "shopdb")!.icon).toBe("postgres");
    for (const node of topic.nodes.filter((n) => !["orders", "dash"].includes(n.id))) expect(node.cards.length, node.id).toBeGreaterThan(0);
    for (const [id, start] of [["files", "00:30"], ["old", "01:00"], ["new", "01:00"], ["recon", "03:00"]]) expect(topic.nodes.find((n) => n.id === id)!.job, id).toContain(`Airflow starts ${id === "files" ? "the export job" : "it"} at ${start}`);
  });

  it("draws how the readers switch: the API reads the pointer and both sides, each on its own head", () => {
    const listed = pages.find((p) => p.slug === SLUG)!.cards;
    expect(archFaults(switchBoard)).toEqual([]);
    expect(iconFaults(switchBoard)).toEqual([]);
    expect(switchBoard.nodes).toHaveLength(6);
    const into = (id: string) => switchBoard.edges.filter((e) => e.to === id).map((e) => e.from).sort();
    expect(into("api")).toEqual(["new", "old", "shopdb"]);
    expect(into("shopdb")).toEqual(["cutover"]);
    expect(into("dash")).toEqual(["api"]);
    expect(into("cutover")).toEqual([]);
    for (const node of switchBoard.nodes.filter((n) => n.id !== "dash")) {
      expect(node.cards.length, node.id).toBeGreaterThan(0);
      for (const card of node.cards) expect(listed, card).toContain(card);
    }
  });

  it.each([arch[SLUG], switchBoard].flatMap((topic) => [false, true].map((narrow) => ({ topic, narrow }))))("crosses no wire with another, $topic.slug narrow=$narrow", ({ topic, narrow }) => {
    const lines = placeTiers(topic, narrow).edges.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
    expect(lines.length).toBe(topic.edges.length);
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

  // Two edges that end on one point draw one arrowhead, so a reader cannot tell "pointer" from "reads".
  it.each([arch[SLUG], switchBoard].flatMap((topic) => [false, true].map((narrow) => ({ topic, narrow }))))("gives every edge its own arrowhead, $topic.slug narrow=$narrow", ({ topic, narrow }) => {
    const ends = placeTiers(topic, narrow).edges.map(({ edge, points }) => `${points.at(-1)!.join(",")} ${edge.from}>${edge.to}`);
    const at = ends.map((e) => e.split(" ")[0]);
    expect(ends.filter((_, i) => at.indexOf(at[i]) !== i)).toEqual([]);
  });
});
