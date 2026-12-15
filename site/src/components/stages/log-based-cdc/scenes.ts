// Orders 4821 to 4825 through PostgreSQL 19's logical decoding. Every value comes from the run (content/claims/b9.md):
// the pgoutput messages the slot sent and the consumer decoded, the slot read from pg_replication_slots, the source
// rows, and the sink table after each batch the DuckDB merge applied.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/b9.json";

export { capture };

type Step = (typeof capture.steps)[number];
export type Slot = NonNullable<Step["slot"]>;
type SinkRow = (typeof capture.merge.batches)[number]["orders"][number];
type Image = { values: Record<string, string | null>; unchanged: string[] } | null;
type Change = { kind: string; relation: string; old_kind: string | null; old: Image; new: Image };
type Relation = { name: string; replica_identity: string; columns: string[]; key: string[] };
/** One decoded transaction, as loose as the steps' different shapes need. */
export type Tx = {
  xid: number;
  final_lsn: string;
  commit_lsn: string;
  end_lsn: string;
  messages: string;
  relations: Relation[];
  changes: Change[];
  logical_messages: string[][];
};
type Copied = { order_id: string; status: string };

export const KEYS = ["ord_4821", "ord_4822", "ord_4823", "ord_4824", "ord_4825"] as const;
export const CAP = 64 * 1024 * 1024; // max_slot_wal_keep_size in the stall step

export const n = (value: number) => value.toLocaleString("en-US");
/** Bytes as the page prints them: whole bytes under 1 KiB, then KiB and MiB with one decimal. */
export function bytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KiB`;
  return `${(value / 1024 / 1024).toFixed(1)} MiB`;
}
export const short = (key: string) => key.replace("ord_", "");

export const step = (id: string): Step => {
  const found = capture.steps.find((s) => s.id === id);
  if (!found) throw new Error(`no step ${id} in the run`);
  return found;
};
export const txs = (s: Step) => s.transactions as unknown as Tx[];
const batch = (k: number) => capture.merge.batches[k - 1];

/** One line of the message panel: a pgoutput message, or a row the snapshot copied. */
export type Line = { kind: string; text: string };

/** A decoded transaction as one line per message, in the order the slot sent them. */
export function lines(tx: Tx): Line[] {
  const relations = [...tx.relations];
  const changes = [...tx.changes];
  const notes = [...tx.logical_messages];
  return [...tx.messages].map((kind) => {
    if (kind === "B") return { kind, text: `xid ${tx.xid}, final LSN ${tx.final_lsn}` };
    if (kind === "C") return { kind, text: `commit ${tx.commit_lsn}, end ${tx.end_lsn}` };
    if (kind === "M") {
      const [prefix, content] = notes.shift()!;
      return { kind, text: `${prefix}: '${content}'` };
    }
    if (kind === "R") {
      const r = relations.shift()!;
      const key = r.replica_identity === "f" ? "identity full" : `key ${r.key.join(", ")}`;
      return { kind, text: `${r.name}: ${r.columns.length} columns, ${key}` };
    }
    return { kind, text: change(changes.shift()!) };
  });
}

/** What a change carried: the new status, and the old row or key when it came. */
export function change(c: Change): string {
  if (c.kind === "truncate") return `truncate ${c.relation}`;
  const id = (c.new ?? c.old)!.values.order_id;
  if (c.kind === "delete") return `${id} ${c.old_kind}: ${c.old_kind === "K" ? "key only" : "old row"}`;
  const now = c.new!;
  const toast = now.unchanged.length ? `, ${now.unchanged.join(", ")} 'u'` : "";
  // channel only where it was set: no old row came, or the old row held another value.
  const set = now.values.channel && (!c.old || c.old.values.channel !== now.values.channel);
  const extra = set ? `, channel ${now.values.channel}` : "";
  const old = c.old_kind === "K" ? `K: ${c.old!.values.order_id} → ` : c.old ? `O: ${c.old.values.status} → ` : "";
  return `${id} ${old}N: ${now.values.status}${extra}${toast}`;
}

/** What the stage shows at one step. */
export type Moment = {
  lines: readonly Line[];
  slot: Slot | null;
  /** The slot line under the bar: what to read off it at this step. */
  slotNote: string;
  source: Record<string, string>;
  sink: Record<string, string>;
  /** The batch the sink last applied, or null before the first. */
  sinkBatch: number | null;
};

const sourceOf = (s: Step) => Object.fromEntries(s.source.map((r) => [r.order_id, r.status]));
const sinkOf = (rows: readonly SinkRow[]) => Object.fromEntries(rows.map((r) => [r.order_id, r.deleted ? "deleted" : r.status]));

const snapshot = step("snapshot");
const insert = step("insert");
const update = step("update");
const del = step("delete");
const toast = step("toast");
const full = step("full");
const tx = step("transaction");
const schema = step("schema");
const merged = step("merge");
const crash = step("crash");
const again = step("redeliver");
const idle = step("idle");
const beat = step("heartbeat");
const stall = step("stall");
const fresh = step("resnapshot");

const copied = (s: Step) => (s.snapshot_rows as Copied[]).map((r) => ({ kind: "copy", text: `${r.order_id} ${r.status}` }));
const stream = (s: Step) => txs(s).flatMap(lines);
const first = (s: Step) => txs(s)[0];
const firstChange = (s: Step) => first(s).changes[0];
const slotOf = (s: Step) => s.slot as Slot;

const moment = (s: Step, slotNote: string, sinkBatch: number | null, shown: Line[] = stream(s)): Moment => ({
  lines: shown,
  slot: (s.slot as Slot | null) ?? null,
  slotNote,
  source: sourceOf(s),
  sink: sinkBatch ? sinkOf(batch(sinkBatch).orders) : {},
  sinkBatch,
});

const confirmed = (s: Step) => `confirmed ${slotOf(s).confirmed_flush_lsn}`;
const created = (s: Step) => s.created as { consistent_point: string };
const stallLast = slotOf(stall);
const stallReadings = stall.readings as Slot[];
const reconciled = batch(5).orders.find((r) => r.deleted && !batch(5).before_reconcile!.find((b) => b.order_id === r.order_id && b.deleted))!;
const lost = step("lost").peek as { sqlstate: string };

export const STEPS = [
  {
    phase: "snapshot",
    title: "Create the slot, copy the rows",
    text: `The slot starts at ${created(snapshot).consistent_point}. The copy, under its exported snapshot, has ${(snapshot.snapshot_rows as Copied[]).length} rows; the table has ${snapshot.rows_now}.`,
    moment: moment(snapshot, confirmed(snapshot), 1, copied(snapshot)),
  },
  {
    phase: "stream",
    title: "The insert the copy did not see",
    text: `${short(firstChange(insert).new!.values.order_id!)} committed after the slot's start: Begin, Relation, Insert, Commit at ${first(insert).commit_lsn}.`,
    moment: moment(insert, confirmed(insert), 1),
  },
  {
    phase: "stream",
    title: "An update under the default identity",
    text: `${short(firstChange(update).new!.values.order_id!)} goes to ${firstChange(update).new!.values.status}. Under REPLICA IDENTITY DEFAULT, no old row comes with it.`,
    moment: moment(update, confirmed(update), 1),
  },
  {
    phase: "stream",
    title: "A delete sends the key only",
    text: `DELETE ${short(firstChange(del).old!.values.order_id!)} carries a key tuple: order_id is set, the other ${Object.keys(firstChange(del).old!.values).length - 1} columns are null.`,
    moment: moment(del, confirmed(del), 1),
  },
  {
    phase: "stream",
    title: "A large value is not sent",
    text: `${short(firstChange(toast).new!.values.order_id!)}'s ${n(toast.source.find((r) => r.order_id === firstChange(toast).new!.values.order_id)!.invoice_chars!)}-character invoice did not change: its column comes as 'u', with no value.`,
    moment: moment(toast, confirmed(toast), 1),
  },
  {
    phase: "stream",
    title: "REPLICA IDENTITY FULL sends the old row",
    text: `A new Relation message, then ${short(firstChange(full).new!.values.order_id!)}'s update with an old tuple: O status ${firstChange(full).old!.values.status}, N status ${firstChange(full).new!.values.status}.`,
    moment: moment(full, confirmed(full), 1),
  },
  {
    phase: "stream",
    title: "Two changes, one Begin and one Commit",
    text: `Insert ${short(firstChange(tx).new!.values.order_id!)} and refund ${short(first(tx).changes[1].new!.values.order_id!)} arrive between one Begin and one Commit, at ${first(tx).commit_lsn}.`,
    moment: moment(tx, confirmed(tx), 1),
  },
  {
    phase: "stream",
    title: "A new column arrives in a Relation message",
    text: `ADD COLUMN sends nothing. Before ${short(firstChange(schema).new!.values.order_id!)}'s next update, a Relation message lists ${first(schema).relations[0].columns.length} columns, not ${first(full).relations[0].columns.length}.`,
    moment: moment(schema, confirmed(schema), 1),
  },
  {
    phase: "restart",
    title: "Merge, commit, then advance",
    text: `Batch 2 merges ${batch(2).records} changes and commits. Only then does the consumer advance the slot, to ${merged.advanced_to}.`,
    moment: moment(merged, confirmed(merged), 2, []),
  },
  {
    phase: "restart",
    title: "Merged, then the consumer dies",
    text: `Two updates are merged as batch 3, then the consumer dies before it advances. The slot stays at ${slotOf(crash).confirmed_flush_lsn}.`,
    moment: moment(crash, `${confirmed(crash)}, no advance`, 3),
  },
  {
    phase: "restart",
    title: "The same transactions, sent again",
    text: `A new consumer peeks and gets both again, same commit LSNs. The merge skips them, then advances to ${again.advanced_to}.`,
    moment: moment(again, confirmed(again), 4),
  },
  {
    phase: "stall",
    title: "Busy WAL, nothing to confirm",
    text: `${n(capture.click_rows.idle)} rows go to clicks, outside the publication. The peek returns nothing; the slot holds ${bytes(slotOf(idle).retained_bytes!)}.`,
    moment: moment(idle, `holding ${bytes(slotOf(idle).retained_bytes!)}`, 4, [{ kind: "none", text: "peek: no transaction" }]),
  },
  {
    phase: "stall",
    title: "A heartbeat, then a running-transactions record",
    text: `A heartbeat confirms at once. Once PostgreSQL logs its running transactions, the next beat leaves ${bytes(slotOf(beat).retained_bytes!)}.`,
    moment: moment(beat, `holding ${bytes(slotOf(beat).retained_bytes!)}`, 4),
  },
  {
    phase: "stall",
    title: "Stopped past the cap: the slot is lost",
    text: `Unread, the slot passes the 64 MiB cap at ${bytes(stallReadings[2].retained_bytes!)}. A checkpoint removes the WAL: ${stallLast.wal_status}, ${stallLast.invalidation_reason}.`,
    moment: moment(stall, `${stallLast.wal_status}: ${stallLast.invalidation_reason}`, 4, []),
  },
  {
    phase: "stall",
    title: "A new slot, a new copy, then reconcile",
    text: `The old slot fails with SQLSTATE ${lost.sqlstate}. A new one copies ${(fresh.snapshot_rows as Copied[]).length} rows; reconcile marks ${short(reconciled.order_id)} deleted.`,
    moment: moment(fresh, `new slot at ${created(fresh).consistent_point}`, 5, copied(fresh)),
  },
];

export const START: Moment = {
  lines: [],
  slot: null,
  slotNote: "no slot yet",
  source: Object.fromEntries((snapshot.snapshot_rows as Copied[]).map((r) => [r.order_id, r.status])),
  sink: {},
  sinkBatch: null,
};

export const scene: Scene = {
  id: "log-based-cdc",
  name: "Orders from the WAL to a merged table",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s, i) => ({ id: `${s.phase}-${i + 1}`, title: s.title, text: s.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "snapshot", label: "Snapshot" },
    { id: "stream", label: "Stream" },
    { id: "restart", label: "Restart" },
    { id: "stall", label: "Stall" },
  ],
  steps: base.steps.map((s, i) => ({ ...s, phase: STEPS[i].phase })) as typeof base.steps,
};

export { stallReadings };
