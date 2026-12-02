// The clock arithmetic of content/claims/e5.md (claims 18 to 20 and practice 1). All times are UTC and our example.
const DAY = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A time in 2026, UTC. `month` counts from 1. */
export const utc = (month: number, day: number, hour = 0, minute = 0) => Date.UTC(2026, month - 1, day, hour, minute);

/** "7 Mar 02:00". */
export function show(at: number) {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}

/** "7 Mar", for a step that has no time of day of its own. */
export const day = (at: number) => show(at).slice(0, -6);

/** The first daily run, at `runHour`, whose cutoff (the run minus `ageDays`) is later than the commit: the snapshot is then older than the age. */
export function firstExpiryRun(commit: number, ageDays: number, runHour: number) {
  let run = Math.floor(commit / DAY) * DAY + runHour * 3_600_000;
  while (!(commit < run - ageDays * DAY)) run += DAY;
  return run;
}

/** S3 adds the noncurrent days to the moment the version became noncurrent and rounds up to the next midnight UTC. */
export const eligibleAt = (noncurrent: number, days: number) => Math.floor((noncurrent + days * DAY) / DAY) * DAY + DAY;

export const deadline = (request: number, days: number) => request + days * DAY;

/** The cutoff an expiry run uses: snapshots committed before it are old enough. */
export const cutoff = (run: number, ageDays: number) => run - ageDays * DAY;

/** Rows to review: a grant per person per table, or per-role table grants plus one membership per person. */
export const grantRows = (people: number, tables: number) => people * tables;
export const roleRows = (roles: number, tables: number, people: number) => roles * tables + people;

/** At least one data event per object read. */
export const eventsPerDay = (queries: number, objects: number) => queries * objects;
