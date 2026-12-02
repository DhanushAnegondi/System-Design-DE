// The checks, and the walkthrough over the compared moments. No "use client": the server builds the trace.
import type { Trace } from "@/player/types";

type Side = { rows: number; orders: number; amount: string };
type Row = { order_id: string; status: string; amount: string };

export type Moment = {
  load: string;
  step: string;
  source: Side;
  target: Side;
  missing: Row[];
  unexpected: Row[];
  row_diff: number;
  row_diff_rows: (Row & { side: string; updated_at: string })[];
};

const CHECKS: [string, (m: Moment) => boolean][] = [
  ["row count", (m) => m.source.rows === m.target.rows],
  ["distinct orders", (m) => m.source.orders === m.target.orders],
  ["sum of amount", (m) => m.source.amount === m.target.amount],
  ["key diff", (m) => !m.missing.length && !m.unexpected.length],
  ["row diff", (m) => m.row_diff === 0],
];

export const failing = (m: Moment) => CHECKS.filter(([, ok]) => !ok(m)).map(([name]) => name);

export const walkId = (m: Pick<Moment, "load" | "step">) => (m.load === "naive" ? `naive-${m.step}` : m.step);

// Both rerun states of the idempotent load come first, then the naive rerun beside them, then the backfill.
const WALK = [
  "load-0001",
  "load-0002",
  "load-0003-run1-commit",
  "load-0003-run2",
  "naive-load-0003-run2",
  "backfill-commit",
];

/** The question page's trace cut to the compared moments, each captioned with its check result. */
export function walkthrough(loads: Trace, naive: Trace, moments: Moment[]): Trace {
  const steps = moments.map((m) => {
    const step = (m.load === "naive" ? naive : loads).steps.find((s) => s.id === m.step);
    if (!step || !WALK.includes(walkId(m))) throw new Error(`no walkthrough step for ${m.load} ${m.step}`);
    const failed = failing(m);
    return {
      ...step,
      // The stage reads the comparison, not table state, and a cut trace cannot replay the diffs it skips.
      diff: { files: [], pointers: [], rows: [] },
      id: walkId(m),
      title: `${m.load === "naive" ? "Naive" : "Idempotent"} load: ${step.title}`,
      caption: `${m.source.rows} rows in the source, ${m.target.rows} in the target. ${
        failed.length ? `Fails: ${failed.join(", ")}.` : "Every check passes."
      }`,
    };
  });
  steps.sort((a, b) => WALK.indexOf(a.id) - WALK.indexOf(b.id));
  return { ...loads, steps: steps.map((s, index) => ({ ...s, index })) as unknown as Trace["steps"] };
}
