// The rules of content/claims/f5.md that decide a load, a read or a number: what COPY can tell about a file (claim 3),
// which batches a build reads and which row of a ride it keeps (publish protocol, closed input), what the publish guard
// does after a crash (protocol), the sizing and the bill (claims 15 and 16). Times are minutes since midnight.

/** Load metadata for a file lasts 64 days (claim 3). */
export const COPY_DAYS = 64;
/** One COPY names at most 1,000 files (claim 2). */
export const FILES_LIMIT = 1_000;

/** Minutes since midnight for a clock time. */
export const at = (hour: number, minute: number) => hour * 60 + minute;

/** `01:24` for 84. */
export const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** Minutes from one clock time to the next time that reads `to`, across midnight when needed. */
export const elapsed = (from: number, to: number) => (to - from + 1_440) % 1_440;

/** `b-0129` for 129. */
export const batchId = (n: number) => `b-${String(n).padStart(4, "0")}`;

/** COPY can tell a file's load status while its modified date, its own load or the table's first load is within 64 days. */
export const statusKnown = (modifiedDays: number, fileLoadDays: number, tableFirstLoadDays: number) => Math.min(modifiedDays, fileLoadDays, tableFirstLoadDays) <= COPY_DAYS;

/** What COPY does with an unchanged file: skip a known one, skip an unknown one by default, or load it again under FORCE. */
export const copyOutcome = (known: boolean, force: boolean) => (known ? "not reloaded" : force ? "loaded again" : "skipped");

export type State = "loaded" | "built" | "published" | "failed" | "replaced";
export type Entry = { batch: number; state: State };

/**
 * Our check before a load: a batch that batch_log holds is refused only when COPY can no longer tell its files' status
 * (past 64 days). Within the window the rerun loads nothing twice and sets a load- or build-failed batch back to loaded.
 */
export const rerunCheck = (batch: number, log: readonly Entry[], known: boolean) => (!known && log.some((e) => e.batch === batch) ? "refuse" : "load");

/** The batches a build reads: up to this one and loaded, built or published. A failed or replaced batch's rows stay in raw unread. */
export const readable = (log: readonly Entry[], upTo: number) =>
  log
    .filter((e) => e.batch <= upTo && (e.state === "loaded" || e.state === "built" || e.state === "published"))
    .map((e) => e.batch)
    .sort((a, b) => a - b);

/** Staging keeps one row per ride: the one from the highest readable batch. */
export function newestPerRide<R extends { ride: string; batch: number }>(rows: readonly R[], batches: readonly number[]): R[] {
  const newest = new Map<string, R>();
  for (const row of rows) {
    const kept = newest.get(row.ride);
    if (batches.includes(row.batch) && (!kept || row.batch > kept.batch)) newest.set(row.ride, row);
  }
  return [...newest.values()];
}

/**
 * The publish guard reads batch_info in each schema and never compares the two: right after a swap the build schema
 * holds the previous batch. Live already holds the built batch means the swap committed and only batch_log is behind.
 */
export function publishGuard({ built, live, build }: { built: number; live: number; build: number }) {
  if (live === built) return "mark published";
  return build === built ? "swap" : "stop";
}

/** COPY statements needed for a number of files. */
export const statementsFor = (files: number) => Math.ceil(files / FILES_LIMIT);

export const megabytes = (rides: number, bytes: number) => (rides * bytes) / 1e6;
export const mbPerFile = (rides: number, bytes: number, files: number) => megabytes(rides, bytes) / files;

/** Credits a warehouse bills for a run: the rate an hour, over the run and the auto-suspend wait. */
export const credits = (ratePerHour: number, runMinutes: number, suspendSeconds = 0) => (ratePerHour * (runMinutes + suspendSeconds / 60)) / 60;

const LOAD = { rate: 1, minutes: 2 };
const BUILD = { rate: 4, minutes: 20 };
/** Load on an X-Small warehouse and the build on a Medium one, each waiting `suspendSeconds` to suspend. */
export const nightlyCredits = (suspendSeconds: number) => credits(LOAD.rate, LOAD.minutes, suspendSeconds) + credits(BUILD.rate, BUILD.minutes, suspendSeconds);

/** Starts that fall inside a run are skipped: one task graph instance runs at a time. */
export function skippedStarts(first: number, every: number, runEnds: number) {
  const skipped: number[] = [];
  for (let start = first + every; start < runEnds; start += every) skipped.push(start);
  return skipped;
}
