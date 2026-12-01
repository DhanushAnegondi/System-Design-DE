// The lesson's tables and code cards (content/claims/p25.md). Card text is cut from the capture's own copy of the
// SQL file the PostgreSQL run executed, so nothing is retyped (W16; tests/component/partitioning-and-bucketing).
import { CodeCard, Rows } from "@/components/page/data-blocks";
import capture from "@/generated/patterns/p25.json";

const [, ...split] = capture.sql["cards.sql"].replace(/\r\n/g, "\n").split(/^-- step: (\w+)\n/m);
const SQL: Record<string, string> = {};
for (let i = 0; i < split.length; i += 2) SQL[split[i]] = split[i + 1].trimEnd();

/** What each card needs and what it gives. */
const CAPTIONS: Record<string, string> = {
  layouts: "PostgreSQL 16: the same columns split three ways",
  read_day_and_rider: "With the 300 rides loaded and analyzed: one scan, of one part",
  rows_per_bucket: "Rides per rider bucket: 96, 42, 60, 102",
  duplicates: "Ride ids stored more than once: x1, 2 after it arrived with two days",
  load: "Batch b1 staged in ride_in: with our ride_hash function: writes new ids, lists held ones",
  correct: "x1 stored on 03-01, batch fix1 staged for 03-02: a second run raises an error",
  overwrite_present_days: "Replacing only the days in the batch: an empty batch deletes nothing",
  replace: "Needs our replace_day function and a readiness record: returns replaced",
  repair: "Move 03-04 out of rides_default in one transaction, with our is_day_partition check",
  attach: "Add a ready-made table as the partition for 03-05",
  close_day: "Retire 03-01: move the cutoff past it under its day lock, before any detach",
  drop_routes: "Delete the retired day's routes: nothing while its rides are still there",
  detach_in_transaction: "Refused: DETACH CONCURRENTLY cannot run inside a transaction block",
  detach_concurrently: "Outside a transaction, with no default partition",
  partition_state: "Attached, detach pending, detached or gone?",
  detach_finalize: "Finish a detach that was interrupted",
  split_read: "ride_core filled and vacuumed: Buffers: shared hit=2",
};

export function Card({ step }: { step: string }) {
  if (!SQL[step]) throw new Error(`<Card step="${step}">: no card of that name`);
  return (
    <CodeCard lang="sql" caption={CAPTIONS[step]}>
      {SQL[step]}
    </CodeCard>
  );
}

export function PartsRead() {
  const { range, hash, both } = capture.layouts;
  type Got = { leaves: string[] };
  const row = (name: string, total: number, got: { day: Got; rider: Got }) => ({
    Split: name,
    "One day": `${got.day.leaves.length} of ${total}`,
    "One rider": `${got.rider.leaves.length} of ${total}`,
  });
  return <Rows stack={false} caption="Parts each read opens" rows={[row("by day", 3, range), row("by rider, 4", 4, hash), row("day, then 4", 12, both)]} />;
}

export function WhichSplit() {
  const row = (read: string, how: string, price: string) => ({ "The read": read, Split: how, Price: price });
  return (
    <Rows
      caption="Which split for which read"
      rows={[
        row("a day or a range of days", "range by day or month; old days are dropped", "reads without the date touch every partition, and tomorrow's must exist"),
        row("a few values, such as region", "list", "one value much bigger than the rest"),
        row("one rider, or a rider join", "a fixed number of hash buckets by rider", "date reads touch every bucket; you choose the number up front"),
        row("days and riders, large table", "range, then buckets inside", "the part count multiplies"),
        row("few columns of wide rows", "vertical split, in a row store", "a join, and two tables to keep in step"),
      ]}
    />
  );
}

export function WhichKey() {
  const row = (way: string, when: string, price: string) => ({ "Keep it unique by": way, "Pick when": when, Price: price });
  return (
    <Rows
      caption="Keeping ride_id unique"
      rows={[
        row("splitting by ride_id", "lookups by id matter more than date reads", "date reads touch every part"),
        row("a separate key table", "days must stay partitions and an id can arrive with a changed day", "a second write, a large index, keys kept as long as replays happen"),
        row("the day inside the key", "the source never changes a ride's day", "a changed day is accepted as a new ride"),
      ]}
    />
  );
}

const [PER_DAY, ROW_KB, DAYS_KEPT] = [200_000, 1, 730];
const n = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });
const size = (bytes: number) => (bytes >= 1e9 ? `${n(bytes / 1e9)} GB` : `${n(bytes / 1e6)} MB`);

export function ScaleCounts() {
  const day = PER_DAY * ROW_KB * 1000;
  const all = day * DAYS_KEPT;
  const row = (layout: string, parts: number) => ({ "Partitioned by": layout, Parts: n(parts), "Each holds": size(all / parts) });
  return (
    <>
      <p>
        Estimated, assuming {n(PER_DAY)} rides a day, {ROW_KB} kB a ride on disk, 2 years kept and decimal units: {size(day)} a day and {size(Math.round(all / 1e9) * 1e9)} in all.
      </p>
      <Rows stack={false} caption="Parts and sizes" rows={[row("month", 24), row("day", DAYS_KEPT), row("hour", DAYS_KEPT * 24), row("day, 16 buckets", DAYS_KEPT * 16)]} />
    </>
  );
}
