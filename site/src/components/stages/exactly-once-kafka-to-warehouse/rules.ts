// Order O-42 on one partition, and the sizing arithmetic, from content/claims/g6.md. Nothing is run: the numbers are
// arithmetic from assumed inputs, the stage an illustration of our merge rules.

export const PER_SECOND = 500;
export const BYTES = 1_000;
export const RETENTION_HOURS = 168;
export const OUTAGE_HOURS = 6;
export const CAPACITY = 2_000;

export const SIZES = {
  records: PER_SECOND * 3600 * RETENTION_HOURS,
  bytes: PER_SECOND * 3600 * RETENTION_HOURS * BYTES,
  backlog: PER_SECOND * 3600 * OUTAGE_HOURS,
  catchUpSeconds: (PER_SECOND * 3600 * OUTAGE_HOURS) / (CAPACITY - PER_SECOND),
};

/** The records of partition 0: the relay sent ev1 twice. */
export const RECORDS = [
  { offset: 70, event: "ev1", version: 1, status: "created" },
  { offset: 71, event: "ev2", version: 2, status: "paid" },
  { offset: 72, event: "ev1", version: 1, status: "created" },
  { offset: 73, event: "ev3", version: 3, status: "refunded" },
];
const AMOUNT = 20;

export type Token = "kept" | "lost";
type Move = { load: number } | { merge: true } | { restart: true } | { replay: true };

export const STEPS: Move[] = [{ load: 70 }, { merge: true }, { load: 71 }, { restart: true }, { load: 72 }, { merge: true }, { load: 73 }, { merge: true }, { replay: true }];

/** The screen after the first `n` steps, with the channel's token kept or lost at the restart. */
export function state(mode: Token, n: number) {
  const copies = RECORDS.map(() => 0);
  let token: number | null = null;
  let resume: number | null = null;
  let order: number | null = null;
  const loaded = (offset: number) => {
    copies[offset - 70] += 1;
    token = Math.max(token ?? offset, offset);
  };
  for (const move of STEPS.slice(0, n)) {
    if ("load" in move) loaded(move.load);
    else if ("merge" in move) {
      // Highest version in raw wins, and only if it is newer than the row.
      for (const [i, r] of RECORDS.entries()) if (copies[i] && r.version > (order ?? 0)) order = r.version;
    } else if ("restart" in move) {
      // With no token we assume the connector reads from the first record again; the docs do not say (sheet, Open).
      resume = mode === "kept" ? token! + 1 : 70;
      for (let offset = resume; offset <= token!; offset++) loaded(offset);
    } else for (const r of RECORDS) loaded(r.offset);
  }
  const status = RECORDS.find((r) => r.version === order)?.status;
  return { copies, token: token as number | null, resume, order, status, revenue: order === null ? null : status === "paid" ? AMOUNT : 0 };
}
