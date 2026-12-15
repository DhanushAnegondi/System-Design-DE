// G10 page parts against values worked out by hand from content/claims/g10.md. Nothing is run: every time, rate and size is
// arithmetic from assumed inputs, the stage is a simulation of the sheet's budget, copy and outage, and the tables are its tables.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/replicate-oltp-to-lake";
import * as data from "@/components/stages/replicate-oltp-to-lake/data";
import {
  afterFailedRuns, backlog, clock, copySeconds, drainSeconds, extraCredits, extraDollars, hms, logGB, logMB, margin, minutes, one, runSeconds, worstCase,
} from "@/components/stages/replicate-oltp-to-lake/rules";
import { BOXES, CAPTIONS, FRAMES, trace } from "@/components/stages/replicate-oltp-to-lake/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "replicate-oltp-to-lake";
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

describe("replicate an OLTP database to the lake", () => {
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

  // 5 + 40 + (60 + 45) + 30 = 180, margin 120. Every 120 s: 5 + 40 + 165 + 30 = 240. Every 300 s: 5 + 40 + 345 + 30 = 420. A failed run adds one interval.
  it("works out the budget, the margin and what a failed run costs", () => {
    expect(worstCase(60, 45)).toBe(180);
    expect(margin(60, 45)).toBe(120);
    expect(worstCase(120, 45)).toBe(240);
    expect(worstCase(300, 45)).toBe(420);
    expect([1, 2, 3].map((failed) => afterFailedRuns(60, 45, failed))).toEqual([240, 300, 360]);
    expect(afterFailedRuns(120, 45, 1)).toBe(360);
    // The ride that ends at 10:00:00 is visible at 10:03:00; each hop's end: 10:00:05, 10:00:45, 10:02:30, 10:03:00.
    const end = clock(10);
    expect([5, 45, 150, 180].map((s) => hms(end + s))).toEqual(["10:00:05", "10:00:45", "10:02:30", "10:03:00"]);
    // A run is 45 s plus 1 s for each 3,000 changes: at the peak of 3,600 changes a run the second term is 1.2 s.
    expect(runSeconds(3_600) - 45).toBeCloseTo(1.2, 5);
  });

  // 400,000 MB / 100 = 4,000 s; 60 KB x 4,000 = 240 MB; 60 x 4,000 = 240,000; 240,000 / 2,940 = 81.63. 08:00:00 + 4,000 s = 09:06:40; + 81.6 s = 09:08:02.
  // 6 h: 60 x 21,600 = 1,296,000, 1.296 GB; / 2,940 = 440.8 s = 7.3 minutes; 18:00:00 + 440.8 s = 18:07:21.
  it("works out the first copy and the outages", () => {
    expect(copySeconds(400, 100)).toBe(4_000);
    expect(backlog(60, 4_000)).toBe(240_000);
    expect(logMB(240_000)).toBe(240);
    expect(one(drainSeconds(240_000, 3_000, 60)!)).toBe(81.6);
    expect([hms(clock(8) + 4_000), hms(clock(9, 6, 40) + 81.6)]).toEqual(["09:06:40", "09:08:02"]);
    expect(backlog(60, 6 * 3_600)).toBe(1_296_000);
    expect(logGB(1_296_000)).toBe(1.296);
    expect(one(drainSeconds(1_296_000, 3_000, 60)!)).toBe(440.8);
    expect(minutes(drainSeconds(1_296_000, 3_000, 60)!)).toBe(7.3);
    expect(hms(clock(18) + 440.8)).toBe("18:07:21");
    // Run by run, worst case: the first tick 60 s after the restart takes 1,299,600 changes in 478.2 s (ends 538.2);
    // the next tick, 540, takes the 480 x 60 = 28,800 that arrived meanwhile in 54.6 s (ends 594.6); a 30 s refresh: 624.6 s.
    expect(runSeconds(1_296_000 + 3_600)).toBeCloseTo(478.2, 5);
    expect(runSeconds(28_800)).toBeCloseTo(54.6, 5);
    expect(Math.ceil((60 + runSeconds(1_299_600)) / 60) * 60).toBe(540);
    expect(minutes(540 + runSeconds(28_800) + 30)).toBe(10.4);
    // The first copy: one run applies the 240,000 changes in 45 + 80 = 125 s.
    expect(runSeconds(240_000)).toBe(125);
    // 72 h: 60 x 259,200 = 15,552,000 changes, 15.552 GB, 15,552,000 / 2,940 = 5,289.8 s = 88 minutes; a resnapshot is 4,000 + 81.6 = 4,082 s = 68 minutes.
    expect(backlog(60, 72 * 3_600)).toBe(15_552_000);
    expect(logGB(15_552_000)).toBe(15.552);
    expect(Math.round(drainSeconds(15_552_000, 3_000, 60)! / 60)).toBe(88);
    expect(Math.round((4_000 + 81.6) / 60)).toBe(68);
    // Practice 5: 7 x 432,000 = 3,024,000 changes, 3.024 GB; / 2,993 = 1,010.4 s. At 60 a second: 25.92 GB, over 15.552 GB.
    expect(logGB(backlog(7, 432_000))).toBe(3.024);
    expect(one(drainSeconds(3_024_000, 3_000, 7)!)).toBe(1_010.4);
    expect(logGB(backlog(60, 432_000))).toBe(25.92);
    expect(logGB(backlog(60, 432_000))).toBeGreaterThan(logGB(15_552_000));
    // 10 times: 600 a second, 155.52 GB, 12,960,000 changes, 12,960,000 / 2,400 = 5,400 s. 100 times: 6,000 is above 3,000, so no drain.
    expect(logGB(backlog(600, 72 * 3_600))).toBeCloseTo(155.52, 5);
    expect(backlog(600, 6 * 3_600)).toBe(12_960_000);
    expect(drainSeconds(12_960_000, 3_000, 600)).toBe(5_400);
    expect(drainSeconds(129_600_000, 3_000, 6_000)).toBeNull();
    expect(drainSeconds(1, 3_000, 700)).toBe(1 / 2_300);
    // 24 x 30 = 720 credits; 720 - 216 = 504; 504 x 3 = 1,512.
    expect([extraCredits(), extraDollars()]).toEqual([504, 1_512]);
  });

  it("gives the size, budget and cadence tables the values of the sheet", () => {
    render(
      <>
        <data.Size />
        <data.Budget />
        <data.Cadence />
      </>,
    );
    expect(cells(/Estimated, assuming a 400 GB table/)).toEqual([
      ["Changes a day at an average of 7 a second", "604,800"],
      ["Log written at the peak", "60 KB a second"],
      ["Copy of the whole table", "4,000 s, 67 minutes"],
      ["Log held for 72 hours at the peak", "15.55 GB"],
      ["Changes applied a second by one large run", "3,000"],
    ]);
    expect(cells(/the five minutes as four lines/)).toEqual([
      ["1. Read log", "5 s", "5 s"],
      ["2. Write log", "40 s", "45 s"],
      ["3. Apply", "105 s", "150 s"],
      ["4. Refresh", "30 s", "180 s"],
      ["Margin", "120 s", "300 s"],
    ]);
    expect(cells(/the interval between apply runs/).map((r) => [r[0], r[1], r[2]])).toEqual([
      ["60 s", "180 s", "240 s"],
      ["2 minutes", "240 s", "360 s"],
      ["5 minutes", "420 s", "720 s"],
      ["Hourly extract", "3,600 s and more", "one more hour"],
    ]);
  });

  it("gives the outage and scale tables, at most five rows and four columns of short cells", () => {
    render(
      <>
        <data.Outages />
        <data.Scale />
        <data.Choices />
      </>,
    );
    const outages = cells(/what waits after each outage/);
    expect(outages).toEqual([
      ["Down 6 hours", "1,296,000", "7.3 minutes"],
      ["Down 72 hours", "15,552,000", "88 minutes"],
      ["First copy", "240,000", "81.6 s"],
      ["Paused 5 days", "3,024,000", "17 minutes"],
    ]);
    const scale = cells(/10 and 100 times the change rate/);
    expect(scale).toEqual([
      ["Peak changes a second", "60", "600", "6,000"],
      ["Disk for 72 hours of log at the peak", "15.55 GB", "155.5 GB", "1,555 GB"],
      ["Changes waiting after 6 hours at the peak", "1,296,000", "12,960,000", "129,600,000"],
      ["Time to drain them", "7.3 minutes", "90 minutes", "never at the peak"],
      ["Applied a second against the peak", "3,000 against 60", "3,000 against 600", "3,000 against 6,000"],
    ]);
    const choices = cells(/How to replicate/);
    expect(choices.map((r) => r[0])).toEqual(["Openflow connector, merge every minute", "Our loader, stream and task", "Spark or Flink job from Kafka", "Hourly or daily extract"]);
    for (const table of [outages, scale, choices]) {
      expect(table.length).toBeLessThanOrEqual(5);
      for (const row of table) {
        expect(row.length).toBeLessThanOrEqual(4);
        for (const cell of row) expect(cell.length, cell).toBeLessThanOrEqual(80);
      }
    }
  });

  it("gives each of the eight failures a way to notice and repair it", () => {
    const { container } = render(<data.Faults />);
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(8);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    // A failover on 16 waits for the new primary's log point before the resnapshot; a TRUNCATE has two repairs.
    expect(rows[0][2]).toContain("once the new primary's log point is above the last position the control row applied");
    expect(rows[5][2]).toContain("the connector: re-snapshot the table. Our variant: reload with the reload rule");
    expect(rows[4][1]).toContain("only if they are user errors or timeouts");
  });

  // The ride, the copy and the outage in five boxes: each step changes some of them, and the changed boxes carry the accent border.
  it("walks 13 steps with the changed boxes in the accent border, in either variant", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const value = (id: string) => container.querySelector(`[data-value="${id}"]`)!.textContent;
    const lit = () => BOXES.map((b) => b.id).filter((id) => container.querySelector(`[data-box="${id}"]`)!.className.includes("border-accent"));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(BOXES.map((b) => b.id).map(value)).toEqual(["-", "-", "-", "-", "-"]);
    expect(lit()).toEqual([]);
    // Steps 1 to 5: the ride r9 through the four hops.
    next();
    expect(lit()).toEqual(["source", "capture", "warehouse", "reader", "fresh"]);
    expect(value("fresh")).toBe("0 s of 300 s used; the budget ends at 10:05:00");
    next();
    expect([value("capture"), value("fresh"), lit()]).toEqual(["loader read r9 at 10:00:05 (hop 1, 5 s)", "5 s of 300 s used", ["capture", "fresh"]]);
    next();
    expect(value("capture")).toBe("loader wrote r9 to the change log at 10:00:45 (hop 2, 40 s)");
    next();
    expect([value("warehouse"), value("fresh")]).toEqual(["task applied r9 at 10:02:30 (hop 3, 105 s): a run every 60 s, then a run of 45 s", "150 s of 300 s used"]);
    next();
    expect([value("reader"), value("fresh"), lit()]).toEqual(["refreshed at 10:03:00 (hop 4, 30 s): r9 shows as ended", "180 s of 300 s used; the margin is 120 s", ["reader", "fresh"]]);
    // The variant changes the words of the capture and the apply step, not the numbers.
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Connector" })));
    expect([value("capture"), value("warehouse")]).toEqual(["connector wrote r9 to its journal tables at 10:00:45 (hop 2, 40 s)", "merge applied r9 at 10:02:30 (hop 3, 105 s): a merge every 60 s, then a run of 45 s"]);
    expect(value("fresh")).toBe("180 s of 300 s used; the margin is 120 s");
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Stream and task" })));
    // Steps 6 to 9: the first copy; 10 to 13: the outage.
    next();
    expect([value("source"), value("warehouse"), value("reader")]).toEqual(["slot created: snapshot exported at P0; every later change stays in the slot", "control row: loading; nothing is applied yet", "sees not loaded, never zero rows"]);
    next();
    expect(value("source")).toBe("60 a second kept arriving: 240,000 changes, 240 MB of log held by the slot");
    next();
    expect(value("warehouse")).toBe("one run applies the 240,000 changes: 45 s of fixed work plus 80 s at 3,000 a second, 125 s");
    next();
    expect([value("warehouse"), value("reader")]).toEqual(["control row: live, set by the first run after the copy committed", "sees the table; the control row says live"]);
    next();
    expect([value("capture"), value("fresh")]).toEqual(["down since 12:00:00", "the heartbeat ages 1 s every second; alert at 240 s, page at 300 s"]);
    next();
    expect([value("reader"), value("fresh")]).toEqual(["the view shows stale: the newest heartbeat is 300 s old", "300 s: over budget, the page fires; the alert at 240 s fired at 12:04:00"]);
    next();
    expect(value("source")).toBe("6 hours at 60 a second: 1,296,000 changes, 1.296 GB of log held");
    next();
    expect([value("warehouse"), value("fresh")]).toEqual(["440.8 s at the marginal rate; run by run, two runs end about 595 s after the restart", "inside 300 s about 10.4 minutes after the restart, with the 30 s reader refresh"]);
    expect(trace.steps).toHaveLength(13);
    expect(FRAMES.task).toHaveLength(14);
    expect(FRAMES.connector).toHaveLength(14);
    // A box keeps a fixed minimum height so Next does not move while stepping, and scrolls clear of the sticky bar (batch 33 and 34).
    const box = container.querySelector('[data-box="source"]')!;
    expect(box.className).toContain("min-h-[5.5rem]");
    expect(box.className).toContain("sm:min-h-[4.5rem]");
    expect(box.className).toContain("scroll-mb-44");
    expect(box.className).toContain("sm:scroll-mb-34!");
    expect(box.className).toContain("lg:scroll-mt-0");
  });

  it("words each caption in one short line, with a named peak and the settled step", () => {
    expect(CAPTIONS[4]).toBe("10:03:00. A reader sees r9 ended: 180 s used, 120 s of margin.");
    expect(CAPTIONS[10]).toBe("12:05:00. The heartbeat is 300 s old: readers see stale, and the page fires.");
    expect(CAPTIONS[12]).toBe("7.3 minutes at the marginal rate; run by run, back inside 300 s after 10.4 minutes.");
    expect(trace.phases.map((p) => p.label)).toEqual(["Budget", "First copy", "Capture down"]);
    // MI-3: a caption is at most 90 characters, a box value at most 100, so each fits 3 lines on a phone.
    for (const said of CAPTIONS) expect(said.length, said).toBeLessThanOrEqual(90);
    for (const frames of Object.values(FRAMES)) for (const { frame } of frames) for (const said of Object.values(frame)) expect(said.length, said).toBeLessThanOrEqual(100);
  });

  it("states each promise with its condition and names the settings", () => {
    const text = plain();
    for (const said of [
      "every hop gets its own line of the budget", "the worst case is visible at 10:03:00", "all four hops are inside the measure", "after 8 hours with no changes, the first one makes that gap read 8 hours", "a view that shows stale whenever the heartbeat is over 300 s old",
      "two use all 120 s and sit on 300 s", "we alert at 240 s, 80 percent of the budget, and page at 300 s", "the apply hop alone is the interval plus the run, 345 s",
      "the warehouse never suspends and uses 24 x 30 = 720 credits a month", "504 x 3.00 = 1,512 dollars a month", "which is in neither figure",
      "the slot is created first, and the copied rows are stored below every streamed change", "The days before P0 arrive as one row for each key at position P0",
      "There is no gap", "There is no double", "81.6 s", "never zero rows", "the statement timeout with it, since the lower non-zero value applies", "Skipping the snapshot is a trap",
      "marked stale, until the first run after the copy commits", "readers see not loaded during the copy", "so readers are pointed at the archive clone it keeps, or shown not loaded",
      "A TRUNCATE on the source is ignored", "only inserts", "the app's database role has no TRUNCATE privilege (our rule)", "An empty stream is not proof of health",
      "only runs with a user error or a timeout count", "Skipped, canceled and system-error runs do not", "15.55 GB", "a run of 45 + 433 = 478 s takes the backlog", "the 28,800 changes that arrived meanwhile and commits about 595 s after the restart", "after about 10.4 minutes",
      "5,290 s, 88 minutes, which is longer than the 68 minutes of a resnapshot", "which never reaches the lake", "the change log table still holds every row", "a new copy at a new P1",
      "the standby server must be ahead of the subscriber", "a resnapshot (our reading)", "Wait first until the new primary's log point is above the last position the control row applied (ours)",
      "The connector does not check these settings", "has no protection until it is recreated", "synchronized_standby_slots", "At 100 times the 6,000-a-second peak exceeds the assumed 3,000 a second applied",
      "The 700-a-second average does not exceed it", "The first limit is the apply throughput of this one table", "SYSTEM$GET_ICEBERG_TABLE_INFORMATION", "Table Storage Format is set to Iceberg",
    ]) expect(text, said).toContain(said);
    expect(text).toContain("Delivery across a failover is at-least-once");
    expect(page()).not.toContain("```");
    expect(text).not.toMatch(/\bquiet|\breal\b|â€”|time left|remaining|countdown/i);
    // At most 7 h2 including Practice (HI-4), Practice last.
    const h2 = page().match(/<h2 id="[^"]+">[^<]+<\/h2>/g)!;
    expect(h2).toHaveLength(7);
    expect(h2[6]).toContain("Practice");
    // The page names no command or query: setting and function names stay in text.
    expect(page()).not.toMatch(/<CodeCard|<[A-Za-z]*Sql /);
  });

  it("links the built neighbours and never names Debezium outside the link address", () => {
    for (const link of ["/concepts/cdc-to-lakehouse/", "/concepts/cdc-wal-debezium/", "/concepts/batch-stream-or-replay/", "/concepts/governance-access-retention/", "/questions/delete-a-user-everywhere/"]) {
      expect(page(), link).toContain(`(${link})`);
    }
    expect(page().replaceAll("cdc-wal-debezium", "")).not.toMatch(/debezium/i);
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    for (const said of [
      "5 + 40 + (120 + 45) + 30 = 240 s, which leaves 60 s of margin", "giving 360 s, which breaches", "The copy takes 4,000 s and the slot holds 240 MB",
      "The task run's default time limit is one hour", "The backlog is 1,296,000 changes and the log held is 1.296 GB", "about 6 h 2 min", "The connector ignores TRUNCATE",
      "7 x 1 KB x 432,000 s = 3.02 GB", "1,010 s, 17 minutes", "25.9 GB, over the limit", "A stale stream would be repaired from the change log with no copy from the source",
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
    // The app writes the source through the API; the capture alone writes the change log; the task alone writes the tables and the lake files; readers write nothing.
    expect(into("api")).toEqual(["app"]);
    expect(into("pg")).toEqual(["api"]);
    expect(into("capture")).toEqual(["pg"]);
    expect(into("changes")).toEqual(["capture"]);
    expect(into("task")).toEqual(["changes"]);
    expect(into("tables")).toEqual(["task"]);
    expect(into("lake")).toEqual(["task"]);
    expect(into("engine")).toEqual(["lake"]);
    expect(into("dash")).toEqual(["engine"]);
    expect(into("app")).toEqual([]);
    expect(topic.nodes.find((n) => n.id === "pg")!.icon).toBe("postgres");
    expect(topic.nodes.find((n) => n.id === "task")!.icon).toBe("snowflake");
    expect(topic.nodes.find((n) => n.id === "lake")!.icon).toBe("s3");
    // Every node says what it does with a card behind it.
    for (const node of topic.nodes) expect(node.cards.length, node.id).toBeGreaterThan(0);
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
