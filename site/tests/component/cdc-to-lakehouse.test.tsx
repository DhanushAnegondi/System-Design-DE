// F3 page parts against values worked out by hand from content/claims/f3.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StepControls } from "@/components/proto/controls/step-controls";
import { placeTiers } from "@/components/preview/layout";
import parts from "@/components/stages/cdc-to-lakehouse";
import { Choices, Failures, FollowUps, Guard, Sizes } from "@/components/stages/cdc-to-lakehouse/data";
import { applyRun, changeRowsPerDay, gigabytesPerYear, liveKeysAt, megabytes, reloadTombstones, rowsPerRun, runsPerDay, worstWaitMinutes, type Change, type Tables } from "@/components/stages/cdc-to-lakehouse/rules";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

const SLUG = "cdc-to-lakehouse";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const body = () => document.body.textContent!;
const mdx = () => readFileSync(join(process.cwd(), `src/content/concepts/${SLUG}.mdx`), "utf-8");
const asked = () => [...document.querySelectorAll("[data-reveal] details")].map((d) => ({ question: d.querySelector("summary span")!.textContent!, answer: d.textContent! }));
const cells = () => [...document.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((c) => c.textContent));

const insert: Change = { key: "r9", op: "insert", position: 100 };
const update: Change = { key: "r9", op: "update", position: 120, fare: "4.00" };
const remove: Change = { key: "r9", op: "delete", position: 140 };
const start: Tables = { current: {}, history: [], applied: 90 };

describe("CDC to the lakehouse", () => {
  it("is registered as a concept page", () => {
    expect(pages.find((p) => p.slug === SLUG)?.kind).toBe("concept");
  });

  it("applies a change only when its position is higher, and keeps one history row for each key and position", () => {
    // Practice 1: one run reads 100, 120 and 140. The ride ends as a tombstone at 140 and history holds all three.
    const one = applyRun(start, [insert, update, remove]);
    expect(one.current).toEqual({ r9: { position: 140, deleted: true } });
    expect(one.history).toEqual(["r9@100", "r9@120", "r9@140"]);
    expect(one.applied).toBe(140);
    // The same rows arrive out of order and twice: the run sorts them and keeps the result.
    expect(applyRun(start, [remove, update, insert, update, remove])).toEqual(one);
    // Practice 2: a resend of 120 and 140 changes nothing.
    expect(applyRun(one, [update, remove])).toEqual(one);
    // A late insert at 100 cannot bring the ride back; an insert at 160 revives it.
    expect(applyRun(one, [insert]).current.r9).toEqual({ position: 140, deleted: true });
    expect(applyRun(one, [{ key: "r9", op: "insert", position: 160 }]).current.r9).toEqual({ position: 160, deleted: false });
    // A delete for a key never seen writes a tombstone, and the update carries the whole row.
    expect(applyRun(start, [{ key: "r1", op: "delete", position: 110 }]).current.r1).toEqual({ position: 110, deleted: true });
    expect(applyRun(start, [insert, update]).current.r9).toEqual({ position: 120, deleted: false, fare: "4.00" });
  });

  it("counts live keys at one log point and tombstones a reload's missing keys", () => {
    const history = [
      { key: "a", position: 10, op: "insert" as const },
      { key: "a", position: 20, op: "update" as const },
      { key: "b", position: 15, op: "insert" as const },
      { key: "b", position: 30, op: "delete" as const },
      { key: "c", position: 50, op: "insert" as const },
    ];
    // At 40: a is live, b was deleted at 30, c does not exist yet. At 60: a and c.
    expect(liveKeysAt(history, 40)).toBe(1);
    expect(liveKeysAt(history, 60)).toBe(2);
    // A reload at P = 100: x is live below P and missing from the snapshot, so it was deleted while capture was down.
    const current = { x: { position: 40, deleted: false }, y: { position: 40, deleted: false }, z: { position: 40, deleted: true }, w: { position: 100, deleted: false } };
    expect(reloadTombstones(current, ["y"], 100)).toEqual(["x"]);
  });

  it("works out the sizing and the worst wait of claim 17 by hand", () => {
    // 200,000 x 3 + 2% x 200,000 = 604,000; 1,440 / 5 = 288 runs; 604,000 / 288 = 2,097.2; x 300 bytes = 181.2 MB; x 365 = 66,138 MB.
    expect(changeRowsPerDay(200_000, 3, 0.02)).toBe(604_000);
    expect(runsPerDay(5)).toBe(288);
    expect(rowsPerRun(604_000, 288)).toBe(2_097);
    expect(megabytes(604_000, 300)).toBeCloseTo(181.2, 5);
    expect(gigabytesPerYear(181.2)).toBeCloseTo(66.138, 3);
    // A 1-minute run: read by the 5:00 start, applied by 6:00. A 7-minute run: the 5:00 start is skipped, 10:00 + 7 = 17.
    expect(worstWaitMinutes(5, 1)).toBe(6);
    expect(worstWaitMinutes(5, 7)).toBe(17);
    // A 12-minute run skips the 5:00 and 10:00 starts, so the 15:00 start reads it and ends at 27.
    expect(worstWaitMinutes(5, 12)).toBe(27);
  });

  it("walks r9 through the loader, the stream and the task, with a resend, and accents only what changed", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="f3" trace={trace}>
        <StepControls playerId="f3" />
        {stage}
      </PlayerProvider>,
    );
    const keys = ["log", "stream", "current", "history", "control"];
    const read = () => keys.map((k) => container.querySelector(`[data-value=${k}]`)!.textContent).join(" | ");
    const accented = () => [...container.querySelectorAll("[data-box]")].filter((e) => e.className.includes("border-accent")).map((e) => e.getAttribute("data-box"));
    expect(read()).toBe("empty | nothing waiting | no row for r9 | no rows | live, applied to position 90");
    expect(accented()).toEqual([]);
    const two = "insert at 100, update at 120 (fare 4.00)";
    const three = `${two}, delete at 140`;
    const five = `${three}, update at 120 again, delete at 140 again`;
    const idle = "empty, offset moved";
    const settled = "r9 tombstone, position 140 | (r9, 100), (r9, 120), (r9, 140) | live, applied to position 140";
    const expected = [
      [`${two} | 2 rows waiting | no row for r9 | no rows | live, applied to position 90`, ["log", "stream"]],
      [`${two} | ${idle} | r9 live, fare 4.00, position 120 | (r9, 100), (r9, 120) | live, applied to position 120`, ["stream", "current", "history", "control"]],
      [`${three} | ${idle} | ${settled}`, ["log", "current", "history", "control"]],
      [`${five} | 2 rows waiting | ${settled}`, ["log", "stream"]],
      [`${five} | ${idle} | ${settled}`, ["stream"]],
    ] as const;
    for (const [want, changed] of expected) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(read()).toBe(want);
      // SA-5: only what changed at this step carries the accent border.
      expect(accented(), want).toEqual(changed);
    }
    expect(trace.steps).toHaveLength(5);
    expect(trace.steps.map((s) => s.phase)).toEqual(["land", "apply", "apply", "resend", "resend"]);
    expect(body()).toMatch(/simulated/);
    // The peak step says what it proves; the last step is the settled one.
    expect(trace.steps[4].caption).toBe("Neither resent row is above 140, so the tables stay as they were.");
    // MI-3: a caption is one sentence of at most 90 characters, so it fits 3 lines on a phone.
    for (const step of trace.steps) {
      expect(step.caption.length, step.caption).toBeLessThanOrEqual(90);
      expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(step.caption)], step.caption).toHaveLength(1);
    }
  });

  it("shows the guard, the sizing, five failures, the choice and four follow-ups", () => {
    render(<Guard />);
    expect(cells().map((c) => c[0])).toEqual(["update at 120, fare 4.00", "the same update again", "delete at 140", "insert at 100, delivered late", "insert of r9 again at 160"]);
    expect(cells()[3]).toEqual(["insert at 100, delivered late", "Stored tombstone at 140. Ignored: 100 is below 140, so the ride stays deleted"]);
    cleanup();
    render(<Choices />);
    expect(cells().map((c) => c[0])).toEqual(["Stream and task in the warehouse", "A managed connector", "A Spark or Flink job into Iceberg or Delta"]);
    expect(cells()[1][2]).toContain("An unsupported change stops that table");
    cleanup();
    render(<Sizes />);
    expect(cells()).toEqual([
      ["Change rows a day", "200,000 x 3 + 2% x 200,000 = 604,000"],
      ["Task runs a day", "1,440 / 5 = 288"],
      ["Rows in a run, on average", "604,000 / 288 = 2,097"],
      ["Change log a day", "604,000 x 300 bytes = 181.2 MB"],
      ["Change log a year", "181.2 MB x 365 = 66.1 GB"],
    ]);
    for (const words of ["Estimated, assuming", "300 bytes a payload", "about 6 minutes", "about 17 minutes", "skipped", "up to 14 days by default", "Alert on the suspension, not on the staleness", "trim only rows at or below the control row's applied position"]) expect(body(), words).toContain(words);
    cleanup();
    render(<Failures />);
    expect(asked()).toHaveLength(5);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/You notice: .+Repair: .+/);
    const stale = asked()[0].answer;
    for (const words of ["create a new stream on rides_changes first", "whose key and position are not yet in history", "absorbs the overlap", "No source reload is needed"]) expect(stale, words).toContain(words);
    expect(asked()[2].answer).toContain("reload rule");
    cleanup();
    render(<FollowUps />);
    expect(asked()).toHaveLength(4);
    for (const f of asked()) expect(f.answer, f.question).toMatch(/Strong: .+Weak: .+/);
    expect(asked()[3].answer).toContain("overrun");
    // W15 and TX-1: no filler, no markdown marks and no provenance wording in what is built.
    expect(body()).not.toMatch(/`|\*\*|\bquiet(ly)?\b|\breal\b|the docs|its docs/i);
  });

  it("keeps the sheet's conditions, settings and protocol on the page", () => {
    render(<><Guard /><Choices /><Sizes /><Failures /><FollowUps /></>);
    const text = mdx() + body();
    for (const words of [
      "only writer of that table",
      "we never update a change row",
      "every state of every row from every changeset",
      "none is netted away",
      "one change row per key and position",
      "several source rows make the update or delete of one target row ambiguous",
      "duplicate source rows with no match are all inserted",
      "higher than the one stored for the key",
      "(key, position) is not there yet",
      "after a crash it can send recent changes again",
      "a delete for a key not yet seen also writes a tombstone",
      "carries the whole row",
      "_SNOWFLAKE_DELETED",
      "rather than physically removing",
      "physical delete in every copy",
      "erase only after the control row has applied the ride's delete",
      "skip any change row for an erased key at or below that position",
      "the one exception to the loader being the only writer",
      "replicates only INSERT",
      "ignores TRUNCATE",
      "taken at one log point P",
      "always off by the changes still on their way",
      "up to the start of the run's transaction",
      "moves only when that transaction commits",
      "a start that falls inside a run is skipped",
      "must not catch an error and then commit",
      "raises the error again",
      "snapshot taken at log point P0",
      "sorts below every streamed change",
      "until the first run after the copy commits",
      "not loaded",
      "nullable column",
      "only where the current value is NULL and the stored position is below P",
      "renamed with a suffix",
      "two rows exist",
      "different Snowflake type",
      "an empty stream is luck, not a drain",
      "pause the loader",
      "is not proof of health",
      "a green task proves neither",
      "READ COMMITTED",
      "in one statement",
      "reopened with a new version number",
      "Iceberg format version 2 (V2)",
      "That is where the lakehouse comes in",
      "Snowflake's documented behaviour",
      "[quarantine](/concepts/medallion-lakehouse/)",
      "a change set aside leaves its key wrong",
      "its **offset** is where that bookmark stands",
      "the source's bookmark for one reader of its log",
      "Do not edit the current table's rows",
      "so rides deleted while capture was down become tombstones",
      "your own cloud storage when it uses an external volume",
      "foreachBatch",
      "at-least-once",
      "only one source record can update any given target row",
      "Fail Table",
      "Log Errors and Continue",
      "For money rows we choose stop",
      "every 10 seconds",
      "triggered task",
      "The task procedure runs every reload from a source snapshot at log point P",
      "is not tombstoned",
    ]) expect(text.toLowerCase(), words).toContain(words.toLowerCase());
    // The three schema steps keep their order: the tables, then the task, then the source.
    const steps = ["Add the nullable column to", "Change the task to read it", "Add the column at the source"];
    steps.forEach((s, i) => i && expect(mdx().indexOf(s), s).toBeGreaterThan(mdx().indexOf(steps[i - 1])));
    // The page runs nothing: no command, query or code block, no filler, path or provenance wording.
    expect(mdx()).not.toMatch(/```|<CodeCard|SELECT |scripts\/|\.py\b|as you saw|the run above|\breal\b|\bquiet(ly)?\b|the docs|its docs|docs say/i);
    // The user's rule: Snowflake streams and tasks lead, so no capture tool is named (the neighbour's slug is not a name).
    // It reads the page text, the built tables and the board, case blind.
    expect((mdx() + body() + JSON.stringify(arch[SLUG])).replaceAll("cdc-wal-debezium", "")).not.toMatch(/debezium/i);
    expect(mdx().match(/^## /gm)!.length).toBeLessThanOrEqual(7);
    // SP-4: the first paragraph under every h2 is one sentence.
    const openings = [...mdx().matchAll(/^## .+\r?\n\r?\n(.+)$/gm)].map((m) => m[1]);
    expect(openings).toHaveLength(mdx().match(/^## /gm)!.length);
    for (const opening of openings) expect([...new Intl.Segmenter("en", { granularity: "sentence" }).segment(opening)], opening).toHaveLength(1);
    // W1: the first sentence names no tool. PA-2: no countdown words.
    expect(openings[0]).not.toMatch(/Kafka|Spark|Flink|Snowflake|PostgreSQL|Debezium/);
    expect(text).not.toMatch(/time (left|remaining)/i);
    // An attribute is not parsed as markdown, so a backtick there would be shown as typed.
    expect(mdx()).not.toMatch(/(question|label)="[^"]*`/);
    // A stray carriage return or a garbled word would show on the page.
    expect(mdx()).not.toMatch(/\u0000|\bides\b/);
  });

  it("gives five self-contained practice questions with the sheet's answers", () => {
    const practice = mdx().split('data-section="practice"')[1];
    expect(practice.match(/<Reveal question=/g)).toHaveLength(5);
    for (const words of [
      "15 minutes",
      "positions 100 (insert), 120 (update, fare 4.00) and 140 (delete)",
      "one tombstone for r9 with position 140",
      "(r9, 100), (r9, 120) and (r9, 140)",
      "a stream on a mirror table would net them away",
      "positions 120 and 140 of r9 again",
      "not higher than the stored 140",
      "INT to VARCHAR",
      "the task skips its runs and stays green",
      "Do not edit the current table",
      "cannot change a number column to VARCHAR in place",
      "TO_VARCHAR(fare)",
      "deleted while capture was down",
      "every 5 minutes",
      "takes 7 minutes",
      "The 5:00 start is skipped",
      "about 17 minutes",
      "open-ride count",
      "Read both in one statement",
    ]) expect(practice, words).toContain(words);
    expect(practice).not.toMatch(/in the walk|as shown|above|simulation|the stage/i);
  });

  it("links to neighbouring pages instead of repeating them", () => {
    const linked = ["cdc-wal-debezium", "merge-and-stateful-merge", "dimension-history", "replication-with-transformation", "streaming-into-iceberg", "ordered-delivery", "idempotency-keys", "governance-access-retention", "source-target-reconciliation", "stalled-flow-sla-and-lag", "late-data-into-closed-partitions", "medallion-lakehouse", "query-engines-over-the-lake", "catalogs", "kafka-partition-sizing", "spark-structured-streaming", "full-and-incremental-loads"];
    expect(linked.length).toBeGreaterThan(10);
    for (const slug of linked) {
      expect(mdx(), slug).toContain(`](/concepts/${slug}/)`);
      expect(pages.map((p) => p.slug), slug).toContain(slug);
    }
  });

  it("draws the board of the parts and one writer for each table", () => {
    render(<>{parts().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    for (const words of ["Change log", "Apply", "Read"]) expect(panel(), words).toContain(words);
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "In production" })));
    const { nodes, edges } = arch[SLUG];
    expect(nodes).toHaveLength(10);
    for (const node of nodes) expect(screen.getAllByRole("button", { name: new RegExp(`^${node.name},`) }).length, node.name).toBeGreaterThan(0);
    for (const node of nodes) expect(node.job.length, node.name).toBeLessThanOrEqual(170);
    // One writer for each table: the loader alone appends the change log, the task alone writes the ride tables.
    const into = (id: string) => edges.filter((e) => e.kind === "data" && e.to === id).map((e) => e.from);
    expect(into("changes")).toEqual(["loader"]);
    expect(into("tables")).toEqual(["task"]);
    expect(edges.map((e) => `${e.from}>${e.to}:${e.label}`).sort()).toEqual(
      // The app calls the API, which writes the source; the loader reads its log and appends the change log; the task reads the
      // change log and writes the tables; each reader starts at the store and is labelled reads.
      ["app>api:calls", "api>pg:writes", "pg>loader:reads", "loader>changes:appends", "changes>task:reads", "task>tables:writes", "tables>dash:undefined", "tables>analysts:undefined", "tables>finance:undefined"].sort(),
    );
  });

  it.each([false, true])("crosses no wire and merges no two arrowheads, narrow=%s", (narrow) => {
    const placed = placeTiers(arch[SLUG], narrow).edges;
    const lines = placed.map(({ edge, points }) => ({ name: `${edge.from}>${edge.to}`, runs: points.slice(1).map((end, i) => [points[i], end] as const) }));
    expect(lines.length).toBeGreaterThan(0);
    // An upright run and a level run cross when each passes strictly inside the other's span.
    const between = (v: number, a: number, b: number) => v > Math.min(a, b) + 1 && v < Math.max(a, b) - 1;
    const crossed = lines.flatMap((a) =>
      lines.flatMap((b) =>
        a !== b && a.runs.some(([p, q]) => Math.abs(p[0] - q[0]) < 0.01 && b.runs.some(([r, s]) => Math.abs(r[1] - s[1]) < 0.01 && between(p[0], r[0], s[0]) && between(r[1], p[1], q[1])))
          ? [`${a.name} x ${b.name}`]
          : [],
      ),
    );
    expect(crossed).toEqual([]);
    // Two arrows into one node keep their own heads.
    const heads = placed.map(({ points }) => points.at(-1)!);
    const shared = heads.flatMap((a, i) => heads.flatMap((b, j) => (j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 8 ? [`${lines[i].name} | ${lines[j].name}`] : [])));
    expect(shared).toEqual([]);
  });
});
