// G7 page parts against values worked out by hand from content/claims/g7.md. Nothing is run: the sizes and dates are arithmetic
// from assumed inputs, the stage is a simulation of the sheet's clock table, and the tables are the sheet's registry.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/delete-a-user-everywhere";
import * as data from "@/components/stages/delete-a-user-everywhere/data";
import { at, DEADLINE, failSafeEnds, kafkaRemoved, logDeletedBy, openAtOnce, perRequestChecks, plusDays, reachesRetention, REQUEST, requestsADay, requestsAMonth, lastBackupGoes, restoreEnds, stamp } from "@/components/stages/delete-a-user-everywhere/rules";
import { CAPTIONS, FRAMES, trace } from "@/components/stages/delete-a-user-everywhere/scenes";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "delete-a-user-everywhere";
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

describe("delete a user everywhere", () => {
  it("is registered as a 20 minute docs question that cites only listed cards, in the body and in deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect([entry.kind, entry.evidence]).toEqual(["question", "docs"]);
    expect(entry.kind === "question" && entry.minutes).toBe(20);
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    for (const id of used) expect(entry.cards, id).toContain(id);
    // Every listed card backs a sentence in the body, a board node or the deep dive.
    const onBoard = arch[SLUG].nodes.flatMap((n) => n.cards ?? []);
    for (const id of entry.cards) expect([...used, ...onBoard, ...DEEP_DIVE[SLUG].map(([card]) => card)], id).toContain(id);
    expect(DEEP_DIVE[SLUG].length).toBeGreaterThan(3);
    expect(DEEP_DIVE[SLUG].length).toBeLessThanOrEqual(10);
    for (const [id] of DEEP_DIVE[SLUG]) expect(entry.cards, id).toContain(id);
  });

  // 1,000,000 x 0.05% = 500; 500 / 30 = 16.67; 500 x 14 = 7,000; 500 x 17 / 30 = 283.3; 283 x 14 = 3,962. Ten times: 5,000; 2,833.3; 2,833 x 14 = 39,662.
  it("works out the requests, the copy steps and the checks, now and at 10 times", () => {
    expect(requestsAMonth(1_000_000, 0.0005)).toBe(500);
    expect(requestsADay(500)).toBe(16.7);
    expect(openAtOnce(500, 17)).toBe(283);
    expect(openAtOnce(5_000, 17)).toBe(2_833);
    expect(perRequestChecks(283, 14)).toBe(3_962);
    expect(perRequestChecks(2_833, 14)).toBe(39_662);
    render(
      <>
        <data.Size />
        <data.Scale />
      </>,
    );
    expect(cells(/Estimated, assuming 1,000,000 riders/)).toEqual([
      ["Requests a month", "500"],
      ["Requests a day", "about 16.7"],
      ["Copy steps a month", "7,000"],
      ["Requests open at once", "about 283"],
      ["Checks a day, one pass for each copy", "14"],
    ]);
    expect(cells(/10 times the requests/)).toEqual([
      ["Requests a month", "500", "5,000"],
      ["Requests open at once", "283", "2,833"],
      ["Daily checks with one pass for each copy", "14", "14"],
      ["Checks a day, one for each request and copy", "3,962", "39,662"],
    ]);
  });

  // 1 March 10:00 + 30 days = 31 March 10:00. Kafka: 09:59 + 336 h = 15 March 09:59, + 6 min = 10:05. Fail-safe: 10:10 + 1 + 7 days = 9 March 10:10;
  // with 90 days of Time Travel 10:10 + 97 days = 6 June. Backups: 10:02 + 14 days = 15 March 10:02. Logs: 10:00 + 14 days = 15 March 10:00, + 72 h = 18 March 10:00;
  // with 30 days 31 March 10:00, + 72 h = 3 April 10:00.
  it("works out each clock of rider u42 and of the practice", () => {
    expect(stamp(REQUEST)).toBe("1 March 10:00");
    expect(stamp(DEADLINE)).toBe("31 March 10:00");
    expect(stamp(kafkaRemoved(at(3, 1, 9, 59)))).toBe("15 March 10:05");
    expect(stamp(failSafeEnds(at(3, 1, 10, 10), 1))).toBe("9 March 10:10");
    expect(stamp(failSafeEnds(at(3, 1, 10, 10), 90))).toBe("6 June 10:10");
    expect(failSafeEnds(at(3, 1, 10, 10), 90)).toBeGreaterThan(DEADLINE);
    expect(stamp(restoreEnds(at(3, 1, 10, 2), 14))).toBe("15 March 10:02");
    // The 1 March 03:00 backup holds u42 until the window passes the next backup: 2 March 03:00 + 14 days.
    expect(stamp(lastBackupGoes(at(3, 1, 10, 2), 14, 3))).toBe("16 March 03:00");
    expect(stamp(plusDays(at(3, 1, 11, 0), 14))).toBe("15 March 11:00");
    expect(stamp(reachesRetention(REQUEST, 14))).toBe("15 March 10:00");
    expect(stamp(logDeletedBy(REQUEST, 14))).toBe("18 March 10:00");
    expect(stamp(logDeletedBy(REQUEST, 30))).toBe("3 April 10:00");
    expect(logDeletedBy(REQUEST, 30)).toBeGreaterThan(DEADLINE);
    // The erasure job's last log line is on 18 March: 14 days later is 1 April, and 72 hours after that 4 April.
    expect(stamp(logDeletedBy(at(3, 18, 10, 0), 14))).toBe("4 April 10:00");
    // Practice 1: a row deleted on 5 May at 14:20 with 1 day of Time Travel.
    expect(stamp(failSafeEnds(at(5, 5, 14, 20), 1))).toBe("13 May 14:20");
    // Practice 3: the backup of 28 February at 03:00 is still inside 14 days on 12 March, so a restore from it is possible.
    expect(at(3, 12, 0, 0)).toBeLessThan(plusDays(at(2, 28, 3, 0), 14));
    // Complete about 18 March, 13 days before the deadline.
    expect((DEADLINE - at(3, 18, 10, 0)) / 86_400_000).toBe(13);
  });

  // The request in four boxes of text: each step changes the boxes below, and the changed boxes carry the accent border.
  it("walks the request in eight steps with the changed boxes in the accent border", () => {
    const { container } = render(<>{parts().top}</>);
    act(() => void fireEvent.click(screen.getByRole("radio", { name: "Interactive" })));
    const value = (id: string) => container.querySelector(`[data-value="${id}"]`)!.textContent;
    const lit = () => ["request", "gone", "next"].filter((id) => container.querySelector(`[data-box="${id}"]`)!.className.includes("border-accent"));
    const expected = [
      ["-", "-", "-", []],
      ["open: the account is closed and u42 is on the deletion list", "nothing yet", "app database 10:02, lake 10:05, Snowflake 10:10", ["request", "gone", "next"]],
      ["open: waiting for loads that started before 10:00", "hidden: app database, cache, search 10:02; lake 10:05; Snowflake tables and copies 10:10", "cache key deleted again 10:12 and checked 10:22; vacuum by 10:30", ["request", "gone", "next"]],
      ["closed: no earlier load is still running (assumed); the rider is told it is hidden", "removed: the app database's old versions, after the transactions open at 10:02 have ended", "2 March: raw files rewritten, persisted query results gone", ["request", "gone", "next"]],
      ["closed: daily checks run for every copy", "removed: raw files rewritten, old versions deleted by id; persisted query results gone", "7 March lake files, 9 March Fail-safe; Kafka events not before 8 March", ["request", "gone", "next"]],
      ["closed: daily checks run for every copy", "removed: lake table files 7 March 02:00, Fail-safe ended 9 March 10:10", "15 and 16 March: Kafka, search snapshots, database backups", ["gone", "next"]],
      ["closed: daily checks run for every copy", "removed: Kafka events (last at 09:59) by 10:05, search snapshots 11:00, backups 16 March 03:00", "18 March 10:00: application logs", ["gone", "next"]],
      ["closed: daily checks run for every copy", "removed: application logs, the last clock of a deletable copy", "the checks, until the daily margin has passed", ["gone", "next"]],
      ["complete: the rider is told again; the record keeps the id, dates and outcomes", "every deletable copy is removed and verified; query history is the exception", "none: query history stays shown for one year, an exception with an owner", ["request", "gone", "next"]],
    ] as const;
    let step = 0;
    for (const [request, gone, next, marked] of expected) {
      if (step > 0) fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect([value("request"), value("gone"), value("next")], `step ${step}`).toEqual([request, gone, next]);
      expect(lit(), `step ${step}`).toEqual(marked);
      step += 1;
    }
    expect(trace.steps).toHaveLength(8);
    expect(FRAMES).toHaveLength(9);
    // A box keeps a fixed minimum height so Next does not move while stepping (batch 33: 5.5rem on a phone, 4.5rem from sm up).
    const box = container.querySelector('[data-box="request"]')!;
    expect(box.className).toContain("min-h-[5.5rem]");
    expect(box.className).toContain("sm:min-h-[4.5rem]");
  });

  it("words each caption in one short line, with a named peak and the settled step", () => {
    expect(CAPTIONS[0]).toBe("1 March 10:00. The account is closed to new writes and u42 goes on the deletion list.");
    expect(CAPTIONS[5]).toBe("15 and 16 March. Kafka, old search snapshots and database backups reach their clocks.");
    expect(CAPTIONS[7]).toBe("Complete: about 18 March plus the check margin, 13 days before the 31 March deadline.");
    expect(trace.phases.map((p) => p.label)).toEqual(["Hidden", "Clocks run", "Complete"]);
    // MI-3: a caption is at most 90 characters, a box value at most 100, so each fits 3 lines on a phone.
    for (const said of CAPTIONS) expect(said.length, said).toBeLessThanOrEqual(90);
    for (const { frame } of FRAMES) for (const said of Object.values(frame)) expect(said.length, said).toBeLessThanOrEqual(100);
  });

  it("lists 15 copies in three tables of five, 14 with a delete step and a check", () => {
    render(
      <>
        <data.AppCopies />
        <data.StreamCopies />
        <data.PipelineCopies />
      </>,
    );
    const groups = [cells(/Copies next to the app/), cells(/stream, the lake and the warehouse/), cells(/Copies our pipeline makes/)];
    expect(groups.map((g) => g.length)).toEqual([5, 5, 5]);
    // Four columns at most, each cell short enough for a stacked row at 390 px.
    for (const row of groups.flat()) {
      expect(row).toHaveLength(4);
      for (const cell of row) expect(cell.length, cell).toBeLessThanOrEqual(80);
    }
    const copies = groups.flat().map((r) => r[0]);
    expect(new Set(copies).size).toBe(15);
    // The one exception has no delete step; the other 14 each have one.
    const noStep = groups.flat().filter((r) => r[1].startsWith("None"));
    expect(noStep.map((r) => r[0])).toEqual(["Query history, results"]);
    expect(groups.flat().length - noStep.length).toBe(14);
    expect(groups[0][2]).toEqual(["Cache", "Delete the profile key at once and again one TTL later", "The TTL, 10 minutes", "The key is not found"]);
    expect(groups[0][3]).toEqual(["Search index, snapshots", "Delete by id, rebuild from the app database, then drop the old index", "14 days from the last snapshot of the old files", "No hit by id, old index gone and its snapshots expired"]);
    expect(groups[1][0][2]).toBe("Two 168 hour periods, plus a 5 minute check and a 1 minute delay");
  });

  it("gives u42's clock table six rows that end on 18 March, and the table of what is recorded", () => {
    render(
      <>
        <data.Clocks />
        <data.Tables />
        <data.Choices />
      </>,
    );
    const clocks = cells(/when each clock for u42 ends/);
    expect(clocks.map((r) => r[0])).toEqual(["1 March, 10:02 to 10:30", "2 March", "7 to 9 March", "15 March", "16 March", "18 March"]);
    expect(clocks[0][1]).toBe("Hidden: app database, cache and search index 10:02, lake 10:05, warehouse 10:10. Cache key again 10:12. Vacuum by 10:30");
    expect(clocks[3][1]).toBe("Kafka by about 10:05. Restores to before the delete end 10:02. Last snapshot of old search files expires by 11:00");
    expect(clocks[4][1]).toBe("The 1 March 03:00 database backup, the last with u42 as a live row, goes from 03:00");
    expect(clocks[5][1]).toBe("Application logs by 10:00, the last clock of a deletable copy");
    expect(cells(/What the design records/).map((r) => r[0])).toEqual(["registry (a file)", "deletion_list", "erasure_requests", "erasure_copies", "export_registry"]);
    expect(cells(/What to do with the data/).map((r) => r[0])).toHaveLength(3);
  });

  it("gives each of the six failures a way to notice and repair it", () => {
    const { container } = render(<data.Faults />);
    const rows = [...container.querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, ...[...d.querySelectorAll("p")].map((p) => p.textContent!)]);
    expect(rows).toHaveLength(6);
    for (const [what, notice, repair] of rows) {
      expect(what).toBeTruthy();
      expect(notice).toMatch(/^You notice: \S/);
      expect(repair).toMatch(/^Repair: \S/);
    }
    expect(rows[0][2]).toContain("run the deletion list again after every restore, open and closed entries");
    // The page cannot give the end date: Snowflake moves the older data in the background and states no time (facts skeptic, batch 34).
    expect(rows[2][2]).toContain("at a time Snowflake does not state");
    expect(rows[2][2]).toContain("ends no sooner than 7 days after the change");
    expect(rows[2][2]).not.toContain("the exception ends 7 days after the change");
    expect(rows[5][1]).toContain("shows unverified");
    expect(rows[5][2]).toContain("never accept the empty result");
  });

  it("states each promise with its condition and names the settings", () => {
    const text = plain();
    for (const said of [
      "deleting is hiding in the first copy and waiting for a clock in every other one", "The registry holds 15 copies", "14 have a step and a check", "about 283 are open at once",
      "the release check fails a change", "the only writer of erasure_copies", "A store that appears later is checked in","Rider ids are never reused",
      "The list lives in the control tier's own store", "A second email about the same id is attached to the open request", "never as removed", "Query history is not in the table",
      "after every transaction open at the delete has ended", "not that the bytes are overwritten", "not proof of erasure", "a later backup can still hold its bytes", "A stalled slot is therefore a copy with no clock", "log.retention.hours", "log.roll.hours",
      "removed by about 15 March 10:05 (our reading) and no earlier than 8 March 09:59", "a consumer lag alert is set under 24 hours", "delete.retention.ms", "an old version goes only by a delete by version id",
      "Fail-safe ends 8 days later, on 9 March at 10:10", "6 June", "MIN_DATA_RETENTION_TIME_IN_DAYS", "no Snowflake Backup covers rider tables", "defaults to ignore", "invalidate",
      "because a clone is writable and independent of its source","gone by 2 March at 10:10", "never by email",
      "the app's request timeout is under 10 minutes", "at 10:12", "A search can confirm it is hidden", "switches readers to it and drops the old index", "last snapshot that holds its files", "15 March at 11:00", "never verified, until they confirm", "15 March at 10:02", "16 March at 03:00", "reads it from there",
      "none is kept past the deadline with rider data", "delete the key", "deleted by 18 March at 10:00", "deleted by 3 April at 10:00", "a random token", "assumed for 7 years", "unverified, never no rows",
      "which is why the check on application logs leaves out the job's own log group", "deleted by 4 April", "repeats that delete, which changes nothing", "closed entries at least as long as the longest restore window",
      "is not volume but a setting", "2,833",
    ]) expect(text, said).toContain(said);
    expect(page()).not.toContain("```");
    expect(page()).not.toMatch(/\bquiet|\breal\b|â€”|time left|remaining|countdown/i);
    // At most 7 h2 including Practice (HI-4), Practice last.
    const h2 = page().match(/<h2 id="[^"]+">[^<]+<\/h2>/g)!;
    expect(h2).toHaveLength(7);
    expect(h2[6]).toContain("Practice");
    // The page names no command or query: setting and view names stay in text.
    expect(page()).not.toMatch(/<CodeCard|<[A-Za-z]*Sql /);
  });

  // Retained copies still have clocks after the request closes.
  it("says closed is not removed, links the neighbours and names the KMS wait", () => {
    const text = plain();
    expect(text).toContain("The old search index, Kafka, the database log, backups, snapshots and logs can still hold the data after closure");
    expect(text).toContain("hidden in every copy we delete from at once and when the last clock ends");
    expect(text).not.toMatch(/hidden everywhere/);
    expect(text).toContain("A long running Time Travel query delays moving data into Fail-safe until it completes");
    expect(page()).toContain("snowflake--time-travel-decrease-within-stays");
    expect(page()).toContain("snowflake--time-travel-decrease-background-no-time");
    expect(text).toContain("a waiting period of 7 to 30 days, 30 by default");
    for (const link of ["/concepts/batch-elt-warehouse/", "/concepts/governance-access-retention/", "/concepts/catalogs/", "/concepts/cdc-to-lakehouse/"]) expect(page(), link).toContain(`(${link})`);
    expect(text).toContain("so step 5 deletes again after its swap");
  });

  it("gives self-contained practice with the sheet's answers and five follow-ups", () => {
    const text = plain();
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
    expect(page().match(/<Reveal question="Follow-up:/g)).toHaveLength(5);
    for (const said of [
      "Time Travel ends on 6 May at 14:20, and Fail-safe runs 7 more days, to 13 May at 14:20", "Set 14 days, or record an exception", "Delete again every rider on the deletion list, open and closed, in one delete",
      "The key is back from 10:03, and without a second delete it would stay until 10:13", "the check at 10:22 finds no key", "with the default ignore nothing happens to the rows of a deleted rider",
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
    // The privacy app writes the request and the list; the job records its copy rows in the registry store, reads it, and is the one writer into each copy.
    expect(into("registry")).toEqual(["job", "privacy"]);
    expect(into("job")).toEqual(["registry"]);
    for (const copy of ["appdb", "cache", "search", "kafka", "lake", "warehouse", "safety"]) expect(into(copy), copy).toEqual(["job"]);
    expect(into("privacy")).toEqual([]);
    expect(topic.nodes.find((n) => n.id === "appdb")!.icon).toBe("postgres");
    expect(topic.nodes.find((n) => n.id === "warehouse")!.icon).toBe("snowflake");
    expect(topic.nodes.find((n) => n.id === "kafka")!.icon).toBe("kafka");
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
