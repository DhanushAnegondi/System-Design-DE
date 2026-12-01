// The captured tables the lesson names (scripts/capture_patterns.py p07).
import { Code, Rows } from "@/components/page/data-blocks";
import loader from "@/generated/patterns/p07-loader.json";
import { after, before, capture, days, prefix, rowsOf, short, total } from "./scenes";

const { append_twice, filter_twice, mixed_day, pointer_swap, guard, crash_before_commit, lost_reply, delta, estimate, practice } = capture;
const fmt = (n: number) => n.toLocaleString("en-US");
const joined = (rows: unknown) => days(rowsOf(rows))[0]?.["sensor and readings"] ?? "none";

export const AppendTwice = () => (
  <Rows caption="One day after the same input was appended twice" rows={rowsOf(append_twice.rows).map((r) => ({ day: short(r[0]), sensor: String(r[1]), readings: r[2] as number }))} />
);

export const Calls = () => (
  <Code>{`day = date(2026, 7, 2)
table.append(rows)
table.overwrite(rows, overwrite_filter=EqualTo("day", day.isoformat()))
table.dynamic_partition_overwrite(rows)
table.overwrite(rows)
table.delete(EqualTo("day", "2026-07-03"))`}</Code>
);

export const FilterTwice = () => (
  <Rows
    caption="The same input overwritten twice"
    rows={filter_twice.map((run, i) => ({ run: i ? "second" : "first", "rows of the day": joined(run.rows), "data file begins": run.files[0].slice(0, 16), "snapshots so far": run.snapshot_ops.join(", ") }))}
  />
);

export const Mixed = () => <Rows caption="A 07-01 row inside the 07-02 input, with no guard" rows={days(rowsOf(mixed_day.unguarded.rows))} />;

export const Swap = () => (
  <Rows
    caption="A second reader, before and after the commit"
    rows={[
      { moment: "just before", "pointer file begins": prefix(pointer_swap.pointer_just_before_commit), rows: before.length, readings: total(before) },
      { moment: "after", "pointer file begins": prefix(pointer_swap.new_pointer), rows: after.length, readings: total(after) },
    ]}
  />
);

export const Delta = () => <Code>{delta.mixed_day.raised}</Code>;

export const Loader = () => <Code>{loader.code.trim()}</Code>;

export function Guard() {
  const cases = [
    ["older input, no guard", "written", guard.older_unguarded.rows],
    ["older input, guard on", guard.older_guarded.result, guard.older_guarded.rows],
    ["same revision, same rows", guard.same_same.result, guard.same_same.rows],
    ["same revision, other rows", guard.same_other.result, guard.same_other.rows],
    ["day emptied, then older input", guard.emptied_then_older.result, guard.emptied_then_older.rows],
  ] as const;
  return <Rows caption="What happened to day 07-02" rows={cases.map(([name, result, rows]) => ({ case: name, result, "rows of the day": joined(rows) }))} />;
}

export function Failures() {
  const { new_files, new_files_in_any_snapshot, pointer_unchanged } = crash_before_commit;
  return (
    <>
      <p>
        Cut after the data files and before the commit, the run left {new_files.length} new data file, {new_files_in_any_snapshot.length ? "named by a snapshot" : "which no snapshot names"}, and the pointer {pointer_unchanged ? "unmoved" : "moved"}.
      </p>
      <Rows
        caption="A reply lost after the commit, then the same call again"
        rows={[
          ["2 rows", lost_reply.nonempty] as const,
          ["empty", lost_reply.empty] as const,
        ].map(([input, r]) => ({ input, "retry answers": r.retry, "snapshots added": r.snapshots_added_on_retry.join(", ") || "none", "rows changed": r.rows_changed_on_retry ? "yes" : "no" }))}
      />
    </>
  );
}

export const Estimate = () => (
  <p>
    Estimated from assumed inputs (10,000 sensors, one reading a minute, 20 stored bytes each): {fmt(estimate.readings_a_day)} readings and {fmt(estimate.megabytes_a_day)} MB a day. Replacing one day of raw readings rewrites all {fmt(estimate.readings_a_day)} rows, even if one is wrong. Replacing 30 days rewrites {fmt(estimate.rows_rewritten_30_days)}. This counts rows, not time or cost.
  </p>
);

export function PracticeRows() {
  return (
    <>
      <Rows caption={`Table before: ${practice.before.rows.length} rows`} rows={days(rowsOf(practice.before.rows))} />
      <Rows caption="Corrected input for 07-02" rows={days(rowsOf(practice.filter.rows).filter((r) => short(r[0]) === "07-02"))} />
    </>
  );
}

export function PracticeAnswer() {
  const choices = [
    ["(a) append", practice.append],
    ["(b) filter day = 07-02", practice.filter],
    ["(c) dynamic", practice.dynamic],
    ["(d) no filter", practice.table_overwrite],
  ] as const;
  return <Rows caption="Result of each choice" rows={choices.map(([choice, r]) => ({ choice, rows: r.rows.length, readings: r.total }))} />;
}
