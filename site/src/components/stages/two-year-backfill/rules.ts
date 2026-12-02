// The load arithmetic and the merge rule of the backfill question, from content/claims/g4.md. Nothing is run: the
// sizes are arithmetic from assumed inputs, the order is an illustration of our rules.

const ORDERS_A_DAY = 500_000;
const DAYS = 730;
const ROW_BYTES = 120;
const ROWS_A_SECOND = 5_000;
const READERS = 4;
const CHANGES_AN_ORDER = 3;
const PEAK = 3;
const MINUTES_A_BATCH = 2;
/** Replay starts from batches this much older than the bulk copy. */
const LOOKBACK_HOURS = 24;

const rows = ORDERS_A_DAY * DAYS;
const secondsADay = ORDERS_A_DAY / ROWS_A_SECOND;
const hours = (secondsADay * DAYS) / 3_600;
const batch = (ORDERS_A_DAY * CHANGES_AN_ORDER) / 24;
const batches = LOOKBACK_HOURS + Math.round(hours / READERS) + 1;

export const SIZES = {
  rows,
  dayBytes: ORDERS_A_DAY * ROW_BYTES,
  copyBytes: rows * ROW_BYTES,
  secondsADay,
  hoursOneReader: hours,
  hoursFourReaders: hours / READERS,
  batch,
  peakBatch: batch * PEAK,
  /** Hourly batches waiting when replay starts: the lookback, and one for each started hour of the copy. */
  batches,
  replayMinutes: batches * MINUTES_A_BATCH,
  /** Batches written while those are replayed: one for each started hour. */
  arrivals: Math.ceil((batches * MINUTES_A_BATCH) / 60),
};

export type Row = { status: string; version: number };
export type Outcome = "inserted" | "replaced" | "unchanged" | "held" | "ignored";

/** Our merge rule for the new table, one order: what is stored afterwards, and what happened. */
export function merge(stored: Row | null, incoming: Row): [Row, Outcome] {
  if (!stored) return [incoming, "inserted"];
  if (incoming.version > stored.version) return [incoming, "replaced"];
  if (incoming.version < stored.version) return [stored, "ignored"];
  return [stored, incoming.status === stored.status ? "unchanged" : "held"];
}
