// The publish rule of content/claims/e1.md ("Publish protocol"), our design, and the arithmetic of claim 16.

/** One ride day as a list names it, or as a table row holds it. */
export type Day = { version: number; rides: number; final: boolean };

export type Outcome = "no-list" | "publish" | "stale" | "same" | "conflict";

/** What the job does for a day, given the rows the table holds for it and the input list the run was fixed to. */
export function decide(stored: readonly Day[], list: Day | null): Outcome {
  if (!list) return "no-list";
  if (stored.length > 1) return "conflict";
  const [row] = stored;
  if (!row || row.version < list.version) return "publish";
  if (row.version > list.version) return "stale";
  return row.rides === list.rides && row.final === list.final ? "same" : "conflict";
}

/** What the dashboard shows for a day: a missing row is not a 0. */
export const onScreen = (row: Day | null) => (row ? `${row.rides.toLocaleString("en-US")} rides, ${row.final ? "final" : "provisional"}` : "not loaded");

/** Rounds of loads when at most `limit` run at once. */
export const rounds = (loads: number, limit: number) => Math.ceil(loads / limit);

export const minutes = (loads: number, limit: number, each: number) => rounds(loads, limit) * each;
