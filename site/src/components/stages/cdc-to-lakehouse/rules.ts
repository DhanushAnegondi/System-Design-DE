// The rules of content/claims/f3.md as functions, so the stage and the tests share one definition.
// A position is a number that rises in the order the source's log delivers changes (ours, claim 3).
export type Op = "insert" | "update" | "delete";
export type Change = { key: string; op: Op; position: number; fare?: string };
export type Current = { position: number; deleted: boolean; fare?: string };
/** `history` holds one entry for each key and position, written `key@position`. */
export type Tables = { current: Record<string, Current>; history: string[]; applied: number };

/**
 * One task run over the change rows it read. It keeps one row per key and position, applies them lowest first, and updates
 * a key's current row only when the row's position is higher than the stored one: a resent or older change is a no-op.
 * A delete writes a tombstone that keeps its position, also for a key not seen before. The update carries the whole row.
 */
export function applyRun({ current, history, applied }: Tables, rows: readonly Change[]): Tables {
  const next = { ...current };
  const kept = new Set(history);
  const log = [...history];
  const once = new Map(rows.map((row) => [`${row.key}@${row.position}`, row]));
  for (const [id, row] of [...once].sort(([, a], [, b]) => a.position - b.position)) {
    if (!kept.has(id)) {
      kept.add(id);
      log.push(id);
    }
    const stored = next[row.key];
    if (stored && row.position <= stored.position) continue;
    next[row.key] = row.op === "delete" ? { position: row.position, deleted: true } : { position: row.position, deleted: false, ...(row.fare ? { fare: row.fare } : {}) };
  }
  return { current: next, history: log, applied: Math.max(applied, ...rows.map((row) => row.position)) };
}

/** The count check at log point P: keys whose latest history row at or before P is not a delete. */
export function liveKeysAt(history: readonly { key: string; position: number; op: Op }[], p: number): number {
  const latest = new Map<string, { position: number; op: Op }>();
  for (const row of history) if (row.position <= p && row.position > (latest.get(row.key)?.position ?? -Infinity)) latest.set(row.key, row);
  return [...latest.values()].filter((row) => row.op !== "delete").length;
}

/** A reload from a snapshot at P: a key live below P and missing from the snapshot was deleted while capture was down. */
export function reloadTombstones(current: Record<string, Current>, snapshotKeys: readonly string[], p: number): string[] {
  return Object.entries(current)
    .filter(([key, row]) => !row.deleted && row.position < p && !snapshotKeys.includes(key))
    .map(([key]) => key);
}

export const changeRowsPerDay = (rides: number, perRide: number, correctedShare: number) => rides * perRide + Math.round(rides * correctedShare);
export const runsPerDay = (intervalMinutes: number) => 1_440 / intervalMinutes;
export const rowsPerRun = (rows: number, runs: number) => Math.round(rows / runs);
export const megabytes = (rows: number, bytes: number) => (rows * bytes) / 1e6;
export const gigabytesPerYear = (megabytesPerDay: number) => (megabytesPerDay * 365) / 1_000;

/**
 * The worst wait, counted from when a change row lands just after a run's transaction starts at minute 0: it is read by the
 * first start after the current run ends (a start inside a run is skipped), then that run takes `run` minutes.
 */
export const worstWaitMinutes = (interval: number, run: number) => (Math.floor(run / interval) + 1) * interval + run;
