// The delay arithmetic and the three late-event policies of the clickstream question, from content/claims/g5.md.
// Nothing is run: the sizes are arithmetic from assumed inputs, the events an illustration of our rules.

const VIEWS_A_DAY = 10_000_000;
const ROW_BYTES = 500;
const PAGES = 5_000;
/** Open or retained hour windows per page, assumed. */
const WINDOWS = 3;
const RECOUNT_DAYS = 3;

/** Assumed share of views arriving in each delay band, in per mille. Cumulative: 95, 99, 99.9, then the rest. */
export const SHARES = [950, 990, 999, 1].map((mille) => ({ share: mille / 10, views: (VIEWS_A_DAY * mille) / 1000 }));

export const SIZES = {
  bytesADay: VIEWS_A_DAY * ROW_BYTES,
  bytesAWeek: VIEWS_A_DAY * ROW_BYTES * 7,
  liveCounts: PAGES * WINDOWS,
  perSecond: VIEWS_A_DAY / 86_400,
  recountRows: VIEWS_A_DAY * RECOUNT_DAYS,
};

export type Policy = "drop" | "lateness" | "repair";

/** The six views, in minutes after 10:00. `at` is when the view happened, `arrives` when we received it. */
export const VIEWS = [
  { id: "v1", at: 10, arrives: 10 },
  { id: "v2", at: 59, arrives: 59 },
  { id: "v3", at: 63, arrives: 63 },
  { id: "v4", at: 58, arrives: 64 },
  { id: "v5", at: 69, arrives: 69 },
  { id: "v6", at: 30, arrives: 300 },
];

/** What happens, in order: a view arrives, or the 10:00 hour is closed from the stored views. */
export const MOMENTS = ["v1", "v2", "v3", "v4", "v5", "close", "v6", "close"];

const HOUR_END = 60;
/** The live job's out-of-orderness bound, and the allowed lateness each policy uses. */
const BOUND = 1;
const LATENESS: Record<Policy, number> = { drop: 0, lateness: 5, repair: 5 };

export const clock = (minute: number) => `${String(10 + Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** The screen after the first `n` moments, under one policy. */
export function state(policy: Policy, n: number) {
  const lateness = LATENESS[policy];
  const repairs = policy === "repair";
  let newest: number | null = null;
  let live = 0;
  let stored = 0;
  let final: number | null = null;
  let reopened = false;
  const fates: Record<string, string> = {};
  for (const moment of MOMENTS.slice(0, n)) {
    if (moment === "close") {
      if (repairs) [final, reopened] = [stored, false];
      continue;
    }
    const view = VIEWS.find((v) => v.id === moment)!;
    const watermark: number | null = newest === null ? null : newest - BOUND;
    if (view.at < HOUR_END) {
      // The window is gone once the watermark has passed its end plus the allowed lateness.
      const gone = watermark !== null && watermark >= HOUR_END + lateness;
      if (!gone) live += 1;
      if (repairs) stored += 1;
      if (final !== null) reopened = true;
      fates[view.id] = gone ? (repairs ? "dropped live, stored" : "dropped live") : "counted";
    } else {
      fates[view.id] = "next hour";
    }
    newest = Math.max(newest ?? view.at, view.at);
  }
  const watermark = newest === null ? null : newest - BOUND;
  const closed = watermark !== null && watermark >= HOUR_END;
  const removed = watermark !== null && watermark >= HOUR_END + lateness;
  // The window holds its last count while it is kept; `live` stops changing once it is removed.
  const kept = removed && lateness > 0 ? "removed" : `answered ${live}, ${removed ? "removed" : "still kept"}`;
  const label = final !== null && !reopened ? "final" : "provisional";
  const published = `${final ?? live}`;
  // The watermark only moves forward, so `closed` also says whether the window has ever answered.
  return {
    watermark,
    fates,
    window: live === 0 ? "no views yet" : closed ? kept : `counting ${live}`,
    final: !repairs ? "no repair" : final === null ? "none yet" : `${final}, ${label}`,
    readers: live === 0 || (!closed && final === null) ? "nothing yet" : repairs ? `${published}, ${label}` : `${live}`,
  };
}
