// B9 page parts: what the reader sees, against values read by hand from the run (content/claims/b9.md): orders 4821
// to 4825 through PostgreSQL 19's logical decoding and a pgoutput consumer, then merged batch by batch in DuckDB. The
// printed SQL is compared with the files the run executed.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { placeTiers } from "@/components/preview/layout";
import { StepControls } from "@/components/proto/controls/step-controls";
import parts from "@/components/stages/log-based-cdc";
import { Batches, Card, Cases, Compare, Identity, PgCard, Quiet, Sizing, Stall } from "@/components/stages/log-based-cdc/data";
import { bytes, capture, lines as messageLines, STEPS, step, txs, type Slot } from "@/components/stages/log-based-cdc/scenes";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";
import curriculum from "@/generated/curriculum.json";
import { stripSqlComments } from "@/lib/sql";
import { PlayerProvider } from "@/player/provider";
import { archFaults } from "../rules/arch";
import { iconFaults } from "../rules/icons";

const SLUG = "log-based-cdc";
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf-8").replace(/\r\n/g, "\n");
const page = () => read(`../../src/content/concepts/${SLUG}.mdx`);
const plain = () => page().replace(/`/g, "").replace(/\*\*/g, "");
function steps(path: string) {
  const [, ...split] = read(path).split(/^-- step: (\w+)\n/m);
  const file = new Map<string, string>();
  for (let i = 0; i < split.length; i += 2) file.set(split[i], split[i + 1].trimEnd());
  return file;
}
const shown = (container: HTMLElement) => [...container.querySelectorAll("pre code > span")].map((line) => line.textContent).join("\n");

function rows(caption: string) {
  const table = screen.getByRole("table", { name: caption });
  return [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent!.trim()));
}

describe("Log-based CDC with PostgreSQL logical decoding", () => {
  it("is registered as a concept page in the ingestion track", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    expect(entry.kind).toBe("concept");
    expect(curriculum.topics.find((t) => t.slug === SLUG)?.track).toBe("ingestion");
  });

  // W16: what a reader copies is what the run executed. Any drift between the page and the files fails here.
  it("prints every SQL card exactly as the run's files hold it, less comments", () => {
    const file = steps("../../../sql/b9/cards.sql");
    const printed = [...page().matchAll(/<Card step="(\w+)"/g)].map((m) => m[1]);
    expect(printed).toEqual(["latest", "merge", "truncate", "reconcile"]);
    // The schema and the column template are described in the text, not printed.
    expect([...file.keys()]).toEqual(["schema", "add_column", ...printed]);
    for (const name of printed) {
      const { container, unmount } = render(<Card step={name} />);
      expect(shown(container), name).toBe(stripSqlComments(file.get(name)!));
      unmount();
    }
    const source = steps("../../../sql/b9/source.sql");
    const sent = [...page().matchAll(/<PgCard step="(\w+)"/g)].map((m) => m[1]);
    expect(sent).toEqual(["peek", "advance", "slot"]);
    for (const name of sent) {
      const { container, unmount } = render(<PgCard step={name as "peek" | "advance" | "slot"} />);
      expect(shown(container), name).toBe(stripSqlComments(source.get(name)!));
      unmount();
    }
    expect(page()).not.toContain("```");
  });

  it("cites only cards in its registry entry, and lists at most 10 of them in Deep dive", () => {
    const entry = pages.find((p) => p.slug === SLUG)!;
    const used = [...page().matchAll(/<Cite id="([^"]+)"/g)].flatMap((m) => m[1].split(" "));
    expect(used.length).toBeGreaterThan(30);
    for (const id of used) expect(entry.cards, id).toContain(id);
    const dive = DEEP_DIVE[SLUG];
    expect(dive.length).toBeGreaterThan(0);
    expect(dive.length).toBeLessThanOrEqual(10);
    for (const [card] of dive) expect(entry.cards, card).toContain(card);
  });

  it("links the pages it builds on", () => {
    // B2, the Snowflake streams page, is the first related page; it links back.
    const [streams] = pages.find((p) => p.slug === SLUG)!.related!;
    for (const href of [`/concepts/${streams}/`, "/concepts/full-and-incremental-loads/", "/concepts/ingestion-patterns/", "/concepts/cdc-to-lakehouse/", "/questions/replicate-oltp-to-lake/"]) {
      expect(page(), href).toContain(`](${href})`);
    }
    expect(read(`../../src/content/concepts/${streams}.mdx`)).toContain(`](/concepts/${SLUG}/)`);
  });

  it("walks the orders from the snapshot to a re-snapshot", () => {
    const { trace, stage } = parts();
    const { container } = render(
      <PlayerProvider id="b9" trace={trace}>
        <StepControls playerId="b9" />
        {stage}
      </PlayerProvider>,
    );
    const note = () => container.querySelector("[data-slot-note]")!.textContent;
    const kinds = () => [...container.querySelectorAll("[data-record]")].map((g) => g.getAttribute("data-record")).join("");
    const cells = (row: string) => [...container.querySelectorAll(`[data-row="${row}"] [data-cell]`)].map((g) => g.getAttribute("data-cell"));
    expect(note()).toBe("no slot yet");
    expect(cells("source")).toEqual(["placed", "placed", "placed", "", ""]);
    expect(cells("sink")).toEqual(["", "", "", "", ""]);

    const b1 = ["placed", "placed", "placed", "", ""];
    const b2 = ["refunded", "deleted", "paid", "paid", "paid"];
    const b3 = ["refunded", "deleted", "shipped", "shipped", "paid"];
    const b5 = ["refunded", "deleted", "shipped", "deleted", "shipped"];
    const copy = "copycopycopy";
    // [slot note, message kinds this step, source statuses, sink statuses]
    const want: [string, string, string[], string[]][] = [
      ["confirmed 0/01BF9680", copy, ["placed", "placed", "placed", "placed", ""], b1],
      ["confirmed 0/01BF9680", "BRIC", ["placed", "placed", "placed", "placed", ""], b1],
      ["confirmed 0/01BF9680", "BUC", ["paid", "placed", "placed", "placed", ""], b1],
      ["confirmed 0/01BF9680", "BDC", ["paid", "", "placed", "placed", ""], b1],
      ["confirmed 0/01BF9680", "BUC", ["paid", "", "paid", "placed", ""], b1],
      ["confirmed 0/01BF9680", "BRUC", ["paid", "", "paid", "paid", ""], b1],
      ["confirmed 0/01BF9680", "BIUC", ["refunded", "", "paid", "paid", "placed"], b1],
      ["confirmed 0/01BF9680", "BRUC", ["refunded", "", "paid", "paid", "paid"], b1],
      ["confirmed 0/01BFA840", "", ["refunded", "", "paid", "paid", "paid"], b2],
      ["confirmed 0/01BFA840, no advance", "BRUCBUC", ["refunded", "", "shipped", "shipped", "paid"], b3],
      ["confirmed 0/01BFDDD0", "BRUCBUC", ["refunded", "", "shipped", "shipped", "paid"], b3],
      ["holding 15.2 MiB", "none", ["refunded", "", "shipped", "shipped", "paid"], b3],
      ["holding 168 B", "BMC", ["refunded", "", "shipped", "shipped", "paid"], b3],
      ["lost: wal_removed", "", ["refunded", "", "shipped", "", "shipped"], b3],
      ["new slot at 0/08667990", copy, ["refunded", "", "shipped", "", "shipped"], b5],
    ];
    want.forEach(([slot, messages, source, sink], i) => {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      expect(note(), `step ${i + 1}`).toBe(slot);
      expect(kinds(), `step ${i + 1}`).toBe(messages);
      expect(cells("source"), `step ${i + 1}`).toEqual(source);
      expect(cells("sink"), `step ${i + 1}`).toEqual(sink);
    });
    expect(trace.steps.map((s) => s.phase)).toEqual([
      "snapshot", "stream", "stream", "stream", "stream", "stream", "stream", "stream", "restart", "restart", "restart", "stall", "stall", "stall", "stall",
    ]);
  });

  it("captions each step with the run's own values", () => {
    // Each read-out fits 3 lines at 390 px (ux-laws MI-3).
    expect(STEPS.map((s) => s.text.length).every((l) => l <= 110)).toBe(true);
    expect(STEPS.map((s) => s.text)).toEqual([
      "The slot starts at 0/01BF9680. The copy, under its exported snapshot, has 3 rows; the table has 4.",
      "4824 committed after the slot's start: Begin, Relation, Insert, Commit at 0/01BF9728.",
      "4821 goes to paid. Under REPLICA IDENTITY DEFAULT, no old row comes with it.",
      "DELETE 4822 carries a key tuple: order_id is set, the other 5 columns are null.",
      "4823's 13,200-character invoice did not change: its column comes as 'u', with no value.",
      "A new Relation message, then 4824's update with an old tuple: O status placed, N status paid.",
      "Insert 4825 and refund 4821 arrive between one Begin and one Commit, at 0/01BF9CF8.",
      "ADD COLUMN sends nothing. Before 4825's next update, a Relation message lists 7 columns, not 6.",
      "Batch 2 merges 8 changes and commits. Only then does the consumer advance the slot, to 0/01BFA840.",
      "Two updates are merged as batch 3, then the consumer dies before it advances. The slot stays at 0/01BFA840.",
      "A new consumer peeks and gets both again, same commit LSNs. The merge skips them, then advances to 0/01BFDDD0.",
      "40,000 rows go to clicks, outside the publication. The peek returns nothing; the slot holds 15.2 MiB.",
      "A heartbeat confirms at once. Once PostgreSQL logs its running transactions, the next beat leaves 168 B.",
      "Unread, the slot passes the 64 MiB cap at 76.0 MiB. A checkpoint removes the WAL: lost, wal_removed.",
      "The old slot fails with SQLSTATE 55000. A new one copies 3 rows; reconcile marks 4824 deleted.",
    ]);
  });

  it("decodes each message the way the protocol defines it", () => {
    const lines = (id: string) => txs(step(id)).flatMap(messageLines).map((l) => `${l.kind} ${l.text}`);
    expect(lines("insert")).toEqual([
      "B xid 671, final LSN 0/01BF9728",
      "R public.orders: 6 columns, key order_id",
      "I ord_4824 N: placed",
      "C commit 0/01BF9728, end 0/01BF9758",
    ]);
    expect(lines("delete")[1]).toBe("D ord_4822 K: key only");
    expect(lines("toast")[1]).toBe("U ord_4823 N: paid, invoice 'u'");
    expect(lines("full")[1]).toBe("R public.orders: 6 columns, identity full");
    expect(lines("schema")[1]).toBe("R public.orders: 7 columns, identity full");
    expect(lines("crash")[2]).toBe("U ord_4823 O: paid → N: shipped, invoice 'u'");
    expect(lines("heartbeat")).toEqual(["B xid 683, final LSN 0/02B32808", "M heartbeat: 'beat'", "C commit 0/02B32808, end 0/02B32838"]);
    expect(lines("truncate")).toEqual([
      "B xid 704, final LSN 0/0867B3A0",
      "R public.orders: 7 columns, key order_id",
      "T truncate public.orders",
      "I ord_4828 N: placed, channel web",
      "C commit 0/0867B3A0, end 0/0867B510",
    ]);
  });

  it("tabulates the tuples, the slot, the merge and the sizing", () => {
    render(
      <>
        <Identity />
        <Quiet />
        <Stall />
        <Batches />
        <Cases />
        <Sizing />
        <Compare />
      </>,
    );
    expect(rows("What the old and new tuples held, by replica identity")).toEqual([
      ["UPDATE 4821", "DEFAULT", "not sent", "status paid"],
      ["DELETE 4822", "DEFAULT", "ord_4822; other columns null", "not sent"],
      ["UPDATE 4823, invoice unchanged", "DEFAULT", "not sent", "status paid, invoice 'u'"],
      ["UPDATE 4824", "FULL", "status placed", "status paid"],
      ["UPDATE 4823, invoice unchanged", "FULL", "status paid, invoice of 13,200 chars", "status shipped, invoice 'u'"],
    ]);
    // 18,312 B = 17.9 KiB; 15,962,496 B, 15,962,608 B and 15,936,176 B = 15.2 MiB.
    expect(rows("A consumer that reads a quiet publication")).toEqual([
      ["before the writes", "0/01BFDDD0", "0/01BF9648", "17.9 KiB"],
      ["after 40,000 rows to clicks", "0/01BFDDD0", "0/01BF9648", "15.2 MiB"],
      ["after one heartbeat", "0/02B32838", "0/01BF9648", "15.2 MiB"],
      ["running transactions logged, one more beat", "0/02B328E0", "0/02B32838", "168 B"],
      ["the same, 40,000 rows later, one transaction open", "0/03A652E8", "0/02B32838", "15.2 MiB"],
    ]);
    // 520 B; 39,850,344 B = 38.00 MiB; 79,700,264 B = 76.01 MiB.
    expect(rows("An unread slot with max_slot_wal_keep_size = 64MB")).toEqual([
      ["cap set, consumer stopped", "520 B", "72,985,312", "reserved", "0/03A65318"],
      ["after 100,000 rows", "38.0 MiB", "33,135,488", "reserved", "0/03A65318"],
      ["past the cap", "76.0 MiB", "-6,714,432", "unreserved", "0/03A65318"],
      ["after CHECKPOINT", "none", "null", "lost", "null"],
    ]);
    expect(rows("The merge, batch by batch after the first")).toEqual([
      ["2", "the 7 streamed transactions", "8", "5", "5", "0"],
      ["3", "2 transactions, then a crash", "2", "2", "2", "0"],
      ["4", "the same 2, sent again", "2", "2", "0", "2"],
      ["5", "a new snapshot", "3", "3", "3", "0"],
      ["8", "batch 2, run again", "8", "5", "0", "5"],
    ]);
    // By hand from the cases: 4826's invoice set then left 'u'; 4823's new invoice (eb2b43), then renamed.
    expect(rows("Five cases a merge must get right, from batches 6 and 7")).toEqual([
      ["Insert 4826, set its invoice, then its status", "I; U with the invoice; U with invoice 'u'", "paid, invoice of 13,200 chars"],
      ["4823 gets a new invoice, then a new status", "U with a new invoice; U with invoice 'u'", "delivered (now 4827), invoice sha256 eb2b43, not sha256 fc5356"],
      ["Key 4823 changed to 4827", "U: K ord_4823, N ord_4827, invoice 'u'", "4823 deleted; 4827 live, invoice of 13,200 chars"],
      ["Another application's message", "M audit, outside any transaction", "passed over"],
      ["TRUNCATE, then insert 4828", "R, T, I in one transaction", "4 live rows deleted; live: 4828"],
    ]);
    // 5 GB an hour x 2, 12 and 60 hours.
    expect(rows("WAL held while the reader is down, at 5 GB of WAL an hour")).toEqual([
      ["2 hours", "10 GB"],
      ["12 hours", "60 GB"],
      ["60 hours", "300 GB"],
    ]);
    expect(rows("Five ways to capture changes").map((r) => r[0])).toEqual(["Watermark extract", "Triggers into a change table", "Snowflake stream", "Your own pgoutput consumer", "A CDC connector on Kafka Connect"]);
    for (const table of screen.getAllByRole("table")) expect(table.querySelectorAll("tbody tr").length).toBeLessThanOrEqual(5);
  });

  it("types the run's outcomes into the text", () => {
    const text = plain();
    const idle = step("idle").slot as Slot;
    const beat = step("heartbeat").slot as Slot;
    expect(bytes(idle.retained_bytes!)).toBe("15.2 MiB");
    expect(bytes(beat.retained_bytes!)).toBe("168 B");
    for (const said of [
      "The slot started at 0/01BF9680", "the copy held 3 rows while the table already had 4", "the first transaction of the stream, at 0/01BF9728",
      "The delete of 4822 shows the cost", "13,200-character invoice came as u", "commit LSN 0/01BF9CF8", "7 columns instead of 6",
      "the slot move from 0/01BF9680 to 0/01BFA840", "The slot still confirmed 0/01BFA840", "Batch 4 is that resend: 2 changes, both skipped",
      "all 5 keys are skipped", "bring 4821, 4823, 4824 and 4825 back after the TRUNCATE, 4823 at paid with no invoice", "40,000 rows written to clicks",
      "its confirmed position at 0/01BFDDD0, holding 15.2 MiB", "moved the confirmed position to 0/02B32838 at once, yet the slot still held 15.2 MiB",
      "the next beat left 168 B", "the confirmed slot held 15.2 MiB until it committed", "the consumer added channel to the target", "Copied rows are stored one below the consistent point",
      "the slot grew to 76.0 MiB", "cap at 64 MiB", "failed with SQLSTATE 55000: can no longer access replication slot \"orders_slot\"",
      "The new slot started at 0/08667990, and its copy of every column held 4821, 4823 and 4825", "does not have a replica identity and publishes updates",
    ]) {
      expect(text, said).toContain(said);
    }
    expect(capture.click_rows.idle).toBe(40000);
    expect(step("heartbeat").beats_after_record).toBe(1);
    expect(step("open").sessions).toEqual([{ state: "idle in transaction", has_xid: true }]);
    expect(step("lost").peek).toEqual({
      sqlstate: "55000",
      message: 'can no longer access replication slot "orders_slot"',
      detail: 'This replication slot has been invalidated due to "wal_removed".',
    });
    expect(capture.merge.append_only).toEqual({ rows: 21, distinct_changes: 19 });
    expect(page().match(/<Reveal question="\d\./g)).toHaveLength(5);
  });

  it("works the practice answers", () => {
    const text = plain();
    expect(0x05800000 - 0x03000000).toBe(41943040);
    expect(41943040 / 1024 / 1024).toBe(40);
    expect(text).toContain("0x05800000 − 0x03000000 = 0x02800000 = 41,943,040 bytes, which is 40 MiB.");
    expect(text).toContain("Up to 30 × 800 = 24,000 changes: the whole batch it merged. With 5 seconds, up to 5 × 800 = 4,000.");
    expect(text).toContain("150 ÷ 3 = 50 hours");
    expect(200 / 3).toBeCloseTo(66.7, 1);
    expect(text).toContain("200 ÷ 3, near 67 hours");
  });

  it("shows the two ideas and the production board", () => {
    expect(parts().lede).toContain("PostgreSQL WAL");
    render(<>{parts().boards}</>);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["A quiet slot holds WAL", "At least once, merged once", "In production"]);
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
    expect(into("pg")).toEqual(["app"]);
    expect(into("consumer")).toEqual(["pg"]);
    expect(into("log")).toEqual(["consumer"]);
    expect(into("table")).toEqual(["merge"]);
    expect(into("check")).toEqual(["pg"]);
    // Readers read only the merged table, never the raw changes.
    expect(into("readers")).toEqual(["table"]);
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
