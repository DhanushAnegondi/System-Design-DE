// The lesson's tables and code cards (content/claims/b9.md). Messages, slot readings and sink rows are the run's; the
// SQL cards print the statements the DuckDB merge and the PostgreSQL consumer executed, so nothing is retyped (W16).
import { CodeCard, Rows } from "@/components/page/data-blocks";
import source from "@/generated/patterns/b9-slot.json";
import { bytes, capture, n, short, step, txs, type Slot } from "./scenes";

const SQL: Record<string, string> = capture.merge.sql;
const CAPTIONS: Record<string, string> = {
  latest: "DuckDB: one row per key, its last change after any TRUNCATE; the consumer has filled each 'u'",
  merge: "DuckDB: apply the batch by column name, skipping anything not newer than the stored commit LSN",
  truncate: "DuckDB: a TRUNCATE flags every live row written before it",
  reconcile: "DuckDB: after a new snapshot, flag live keys it did not return",
};
const SOURCE_CAPTIONS: Record<string, string> = {
  slot: "PostgreSQL: the slot reading taken at every step of the run",
  peek: "PostgreSQL: read every transaction past the confirmed position, without consuming it",
  advance: "PostgreSQL: confirm up to the end LSN of the last merged commit, bound as upto",
};

export function Card({ step: name }: { step: string }) {
  if (!SQL[name]) throw new Error(`<Card step="${name}">: no card of that name`);
  return (
    <CodeCard lang="sql" caption={CAPTIONS[name]}>
      {SQL[name]}
    </CodeCard>
  );
}

/** A statement the consumer sent to PostgreSQL, as sql/b9/source.sql holds it. */
export function PgCard({ step: name }: { step: "slot" | "peek" | "advance" }) {
  return (
    <CodeCard lang="sql" caption={SOURCE_CAPTIONS[name]}>
      {source[name]}
    </CodeCard>
  );
}

type Image = { values: Record<string, string | null>; unchanged: string[] } | null;
/** A row image as a short phrase: absent, the key alone, or the columns that matter here. */
export function image(row: Image, kind: string | null = "N"): string {
  if (!row) return "not sent";
  const v = row.values;
  if (kind === "K") return `${v.order_id}; other columns null`;
  const invoice = row.unchanged.includes("invoice") ? ", invoice 'u'" : v.invoice ? `, invoice of ${n(Number(v.invoice.split(" ")[0]))} chars` : "";
  return `status ${v.status}${invoice}`;
}

export function Identity() {
  const row = (label: string, identity: string, id: string, index = 0) => {
    const c = txs(step(id))[index].changes[0];
    return { Change: label, Identity: identity, "Old (K or O)": image(c.old, c.old_kind), "New (N)": image(c.new) };
  };
  return (
    <Rows
      caption="What the old and new tuples held, by replica identity"
      rows={[
        row("UPDATE 4821", "DEFAULT", "update"),
        row("DELETE 4822", "DEFAULT", "delete"),
        row("UPDATE 4823, invoice unchanged", "DEFAULT", "toast"),
        row("UPDATE 4824", "FULL", "full"),
        row("UPDATE 4823, invoice unchanged", "FULL", "crash"),
      ]}
    />
  );
}

const slotRow = (when: string, s: Slot) => ({
  When: when,
  confirmed_flush_lsn: s.confirmed_flush_lsn,
  restart_lsn: s.restart_lsn ?? "null",
  "WAL held": s.retained_bytes == null ? "none" : bytes(s.retained_bytes),
});

export function Quiet() {
  const idle = step("idle");
  const beat = step("heartbeat");
  const open = step("open");
  return (
    <Rows
      caption="A consumer that reads a quiet publication"
      rows={[
        slotRow("before the writes", idle.slot_before_writes as Slot),
        slotRow(`after ${n(capture.click_rows.idle)} rows to clicks`, idle.slot as Slot),
        slotRow("after one heartbeat", beat.slot_after_first as Slot),
        slotRow("running transactions logged, one more beat", beat.slot as Slot),
        slotRow(`the same, ${n(capture.click_rows.open)} rows later, one transaction open`, open.slot_while_open as Slot),
      ]}
    />
  );
}

export function Stall() {
  const readings = step("stall").readings as Slot[];
  const when = ["cap set, consumer stopped", `after ${n(capture.click_rows.stall_1)} rows`, "past the cap", "after CHECKPOINT"];
  return (
    <Rows
      caption="An unread slot with max_slot_wal_keep_size = 64MB"
      rows={readings.map((r, i) => ({
        When: when[i],
        "WAL held": r.retained_bytes == null ? "none" : bytes(r.retained_bytes),
        safe_wal_size: r.safe_wal_size == null ? "null" : n(r.safe_wal_size),
        wal_status: r.wal_status,
        restart_lsn: r.restart_lsn ?? "null",
      }))}
    />
  );
}

const FROM: Record<number, string> = { 2: "the 7 streamed transactions", 3: "2 transactions, then a crash", 4: "the same 2, sent again", 5: "a new snapshot", 8: "batch 2, run again" };

export function Batches() {
  const batches = capture.merge.batches.filter((b) => FROM[b.batch]);
  const from = (k: number) => FROM[k];
  return (
    <Rows
      caption="The merge, batch by batch after the first"
      rows={batches.map((b) => ({
        Batch: String(b.batch),
        Input: from(b.batch),
        Changes: b.records,
        "Kept per key": b.latest,
        Written: b.inserted + b.applied,
        Skipped: b.skipped,
      }))}
    />
  );
}

/** "13200 chars, sha256 eb2b43d2f79c" as its length, or as the start of its digest. */
const chars = (invoice: string | null) => (invoice ? `${n(Number(invoice.split(" ")[0]))} chars` : "none");
const digest = (invoice: string | null) => (invoice ? `sha256 ${invoice.split(" ").pop()!.slice(0, 6)}` : "none");

/** Batches 6 and 7: what each case sent, and what the target held after its batch. */
export function Cases() {
  const cases = step("cases");
  const list = txs(cases);
  const [six, seven] = [capture.merge.batches[5], capture.merge.batches[6]];
  const row = (key: string) => six.orders.find((r) => r.order_id === key)!;
  const renamed = list[list.length - 1].changes[0];
  const [was, now] = [renamed.old!.values.order_id!, renamed.new!.values.order_id!];
  const alone = (cases.outside as { prefix: string }[])[0];
  const live = seven.orders.filter((r) => !r.deleted).map((r) => short(r.order_id));
  const truncated = txs(step("truncate"))[0].messages;
  const stored = capture.merge.batches[4].orders.find((r) => r.order_id === was)!.invoice;
  return (
    <Rows
      caption="Five cases a merge must get right, from batches 6 and 7"
      rows={[
        { Case: "Insert 4826, set its invoice, then its status", "What came": "I; U with the invoice; U with invoice 'u'", "Target after": `${row("ord_4826").status}, invoice of ${chars(row("ord_4826").invoice)}` },
        { Case: "4823 gets a new invoice, then a new status", "What came": "U with a new invoice; U with invoice 'u'", "Target after": `${row(now).status} (now ${short(now)}), invoice ${digest(row(now).invoice)}, not ${digest(stored)}` },
        { Case: `Key ${short(was)} changed to ${short(now)}`, "What came": `U: K ${was}, N ${now}, invoice 'u'`, "Target after": `${short(was)} ${row(was).deleted ? "deleted" : "live"}; ${short(now)} live, invoice of ${chars(row(now).invoice)}` },
        { Case: "Another application's message", "What came": `M ${alone.prefix}, outside any transaction`, "Target after": "passed over" },
        { Case: "TRUNCATE, then insert 4828", "What came": `${truncated.slice(1, -1).split("").join(", ")} in one transaction`, "Target after": `${seven.truncated} live rows deleted; live: ${live.join(", ")}` },
      ]}
    />
  );
}

export function Compare() {
  const row = (way: string, sees: string, watch: string) => ({ Capture: way, "What it sees": sees, Watch: watch });
  return (
    <Rows
      caption="Five ways to capture changes"
      rows={[
        row("Watermark extract", "the latest state per read; no deletes", "rows committed late"),
        row("Triggers into a change table", "each committed change; TRUNCATE needs its own trigger", "an extra row write per changed row"),
        row("Snowflake stream", "the net change since its offset", "a stream left stale"),
        row("Your own pgoutput consumer", "each committed change, deletes too", "the slot's retained WAL"),
        row("A CDC connector on Kafka Connect", "the same slot, decoded for you", "the slot, and the connector's saved position"),
      ]}
    />
  );
}

// Sizing from stated assumptions, not the run.
export const WAL_PER_HOUR_GB = 5;
export const OUTAGES = [2, 12, 60] as const;

export function Sizing() {
  return (
    <Rows
      caption={`WAL held while the reader is down, at ${WAL_PER_HOUR_GB} GB of WAL an hour`}
      rows={OUTAGES.map((hours) => ({ "Reader down for": `${hours} hours`, "WAL the slot holds": `${n(hours * WAL_PER_HOUR_GB)} GB` }))}
    />
  );
}
