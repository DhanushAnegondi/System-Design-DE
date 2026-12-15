// The tables of the question; sizes are computed from rules.ts.
import { Rows } from "@/components/page/data-blocks";
import { SIZES } from "./rules";

const count = (n: number) => n.toLocaleString("en-US");
// Decimal units: 1 TB is 10^12 bytes.
const unit = (bytes: number) => {
  const [size, name] = bytes >= 1e12 ? [1e12, "TB"] : bytes >= 1e9 ? [1e9, "GB"] : [1e6, "MB"];
  const n = bytes / size;
  return `${+n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2)} ${name}`;
};
const about = (hours: number) => `about ${+hours.toFixed(hours >= 10 ? 0 : 1)}`;

export const History = () => (
  <Rows
    stack={false}
    caption="Estimated, assuming two years at 500,000 orders a day, 120 bytes a row"
    rows={[
      { quantity: "Rows, one per order", value: count(SIZES.rows) },
      { quantity: "One day stored", value: unit(SIZES.dayBytes) },
      { quantity: "One full copy", value: unit(SIZES.copyBytes) },
    ]}
  />
);

export const Reading = () => (
  <Rows
    stack={false}
    caption="Estimated, assuming the replica holds 5,000 rows a second for each reader"
    rows={[
      { reading: "One day, one reader", time: `${SIZES.secondsADay} seconds` },
      { reading: "All days, one reader", time: `about ${SIZES.hoursOneReader.toFixed(1)} hours` },
      { reading: "All days, 4 readers", time: `${about(SIZES.hoursFourReaders)} hours` },
    ]}
  />
);

export const CatchUp = () => (
  <Rows
    stack={false}
    caption="Estimated: the 24-hour lookback plus batches written while the copy runs"
    rows={[
      { quantity: "Average hourly batch, changes", value: count(SIZES.batch) },
      { quantity: "Peak batch, 3 times", value: count(SIZES.peakBatch) },
      { quantity: "Batches waiting", value: `about ${SIZES.batches}` },
      { quantity: "Replay, 2 minutes each", value: `about ${SIZES.replayMinutes} minutes` },
      { quantity: "New during replay", value: `about ${SIZES.arrivals}` },
    ]}
  />
);

export const Scale = () => (
  <Rows
    stack={false}
    caption="Estimated, today and at 10 and 100 times the orders"
    rows={[
      ["today", 1],
      ["10 times", 10],
      ["100 times", 100],
    ].map(([orders, t]) => ({ orders, "one copy": unit(SIZES.copyBytes * Number(t)), "hours, 4 readers": about(SIZES.hoursFourReaders * Number(t)) }))}
  />
);

export const Tables = () => (
  <Rows
    stack={false}
    caption="The tables"
    rows={[
      { table: "db.orders (old)", "one row is": "an order, latest state; finance reads it. Key: order_id" },
      { table: "db.orders_v2 (new)", "one row is": "the same, plus row_version, cancelled_at, counted. Key: order_id, kept by our merge rule" },
      { table: "backfill_day", "one row is": "a placed day: source count, copied count, done. Key: placed day" },
      { table: "v2_bookmark", "one row is": "the last window merged into the new table. Key: a single row" },
    ]}
  />
);

const faults = (caption: string, rows: [string, string, string][]) => (
  <Rows caption={caption} rows={rows.map(([fault, notice, repair]) => ({ fault, "you notice": notice, "you repair": repair }))} />
);

export const EarlyFaults = () =>
  faults("Faults while copying and replaying", [
    ["A day read comes back short or empty", "the count check fails; the day is not done", "fix the source or replica, run the day again"],
    ["A hung old task writes late", "its application still runs, or a late snapshot", "it may pass the conflict check: confirm it ended before replay. Rerun the day only while copying"],
    ["The replica falls behind", "the lag alert", "pause the day tasks, then resume"],
    ["Replay is slower than new batches arrive", "the bookmark's age grows", "give the loader more resources; do not switch"],
  ]);

export const LateFaults = () =>
  faults("Faults at the gate and after the switch", [
    ["A batch is missing", "replay stops at the gap", "restore that file from a backup. With none, extract the window again: it returns the latest state of the orders last changed in it, and later changes come in later batches. Merge it by row version, then continue replay"],
    ["The gate shows unexplained differences", "the day-by-day comparison", "fix the cause, then take a new saved read of each day it touched"],
    ["A wrong rule is found after the switch", "finance totals", "check the old table has caught up, point the view back, build again"],
  ]);
