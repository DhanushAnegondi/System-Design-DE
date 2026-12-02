// The 8 March sample and the arithmetic behind the page (content/claims/f2.md, claims 11, 17 and 18).
// Nothing here is a run: the rows are the example we state, the checks are the rules the page words.

export type Bronze = { id: string; cents: number; file: string };
export type Checked = { row: Bronze; reason: string };
export type Day = { valid: Bronze[]; quarantined: Checked[]; duplicates: number };

/** The 7 bronze rows of 8 March: r2 arrives in both files, r6 carries a fare below 0. */
export const BRONZE: readonly Bronze[] = [
  { id: "r1", cents: 350, file: "part-0001.json" },
  { id: "r2", cents: 400, file: "part-0001.json" },
  { id: "r3", cents: 250, file: "part-0001.json" },
  { id: "r2", cents: 400, file: "part-0002.json" },
  { id: "r4", cents: 500, file: "part-0002.json" },
  { id: "r5", cents: 425, file: "part-0002.json" },
  { id: "r6", cents: -100, file: "part-0002.json" },
];

/**
 * One row per ride id, then the row rule. Copies with the same content merge (the earlier file is kept, the rest count
 * as duplicates). Two contents under one input version are all quarantined as "conflicting copies".
 */
export function checkDay(rows: readonly Bronze[]): Day {
  const day: Day = { valid: [], quarantined: [], duplicates: 0 };
  const ids = [...new Set(rows.map((r) => r.id))];
  for (const id of ids) {
    const copies = rows.filter((r) => r.id === id);
    if (new Set(copies.map((r) => r.cents)).size > 1) {
      day.quarantined.push(...copies.map((row) => ({ row, reason: "conflicting copies" })));
      continue;
    }
    day.duplicates += copies.length - 1;
    const [kept] = [...copies].sort((a, b) => a.file.localeCompare(b.file));
    if (kept.cents < 0) day.quarantined.push({ row: kept, reason: "fare below 0" });
    else day.valid.push(kept);
  }
  return day;
}

/** The share gate: the quarantined share is over the limit (percent of the day's bronze rows). Whole numbers, no rounding. */
export const held = (quarantined: number, bronze: number, limitPercent: number) => quarantined * 100 > limitPercent * bronze;

/** Rows for a share given in tenths of a percent: 5 is 0.5%, 20 is 2%. */
export const permille = (rows: number, tenths: number) => (rows * tenths) / 1000;

export const rawMegabytes = (rides: number, bytes: number) => (rides * bytes) / 1_000_000;

export const usd = (cents: number) => (cents / 100).toFixed(2);

export const percent = (part: number, whole: number) => Math.round((part * 100) / whole);
