// The captured statements and rows the lesson names (scripts/capture_patterns.py p08).
import { Code, Rows } from "@/components/page/data-blocks";
import { stripSqlComments } from "@/lib/sql";
import { capture, held, key, outcomes, rowsOf, type Row } from "./scenes";

const { practice, dedupe, raw_merge, deletes, resend, crash, lost_reply, recovery, estimate } = capture;
const fmt = (n: number) => n.toLocaleString("en-US");
const step = (file: keyof typeof capture.sql, name: string) => capture.sql[file].split(`-- step: ${name}\n`)[1].split("-- step:")[0];

export const Statement = () => <Code>{stripSqlComments(step("003_merge_run.sql", "merge")).trim()}</Code>;

export function Dedupe() {
  return (
    <>
      <Rows caption="Four inputs for one store and product" rows={dedupe.mixed.outcomes.map(([input, outcome]) => ({ input: String(input), outcome: String(outcome) }))} />
      <p>
        The row ended at {held(rowsOf(dedupe.mixed.row)[0])}. A second batch tied two different quantities on a version below its highest: {dedupe.lower_version_tie.status}, and no run was recorded.
      </p>
      <p>Without that step, a MERGE with two candidates for one existing row failed with SQLSTATE {raw_merge.two_updates_one_row.sqlstate}.</p>
    </>
  );
}

export const Deletes = () => (
  <Rows
    caption="A delete at version 3, then an upsert at version 2"
    rows={([["row marked deleted", deletes.marked], ["row removed", deletes.removed]] as const).map(([name, r]) => ({ "after the delete": name, "late upsert": outcomes(r.late_upsert), "row then": held(rowsOf(r.row)[0]) }))}
  />
);

export const Resend = () => (
  <Rows
    caption="The same batch ID again"
    rows={[
      { sent: "same input", answer: resend.status, "comes back": "the earlier outcomes" },
      { sent: "other input", answer: resend.other_content, "comes back": "nothing" },
    ]}
  />
);

export const Crashes = () => (
  <Rows
    caption="A run cut before and after its commit"
    rows={[
      { "cut at": "before commit", "another session sees": `${crash.runs_after_crash} runs, old rows`, "rerun answers": crash.rerun },
      { "cut at": "after commit", "another session sees": `${lost_reply.runs} run`, "rerun answers": lost_reply.retry },
    ]}
  />
);

export function Recovery() {
  const after = rowsOf(recovery.after_bad_run);
  return (
    <>
      <Rows
        caption="The bad run, in bottles"
        rows={(recovery.raw_bad_batch as Row[]).map((raw) => ({
          row: key(raw),
          sent: `${raw[3]} ${raw[4]}`,
          stored: String(after.find((r) => key(r) === key(raw))![2]),
          // A case holds 12 bottles.
          correct: String((raw[3] as number) * 12),
        }))}
      />
      <p>Undo of the bad run was refused while newer runs were applied. The undo order was {recovery.undo_order.map((u) => u[0]).join(", ")}; the rows then equalled the starting rows.</p>
      <Rows caption="Reapplied in the first order" rows={(recovery.replayed as unknown as [string, unknown][]).map(([batch, list]) => ({ batch, outcomes: outcomes(list) }))} />
    </>
  );
}

export const Estimate = () => (
  <p>
    Estimated from assumed inputs: 200 stores with 3,000 products are {fmt(estimate.current_rows)} current rows. If each run changes 50,000 keys, runs 24 times a day and before-images are kept 7 days, that is {fmt(estimate.before_image_rows)} before-image rows.
  </p>
);

type Input = [store: string, product: string, op: string, version: number];
// The practice batches of scripts/capture_p08.py (RUN_1, RUN_2).
const RUN_1: Input[] = [
  ["S1", "milk", "upsert 9", 4],
  ["S1", "eggs", "upsert 30", 5],
  ["S2", "bread", "upsert 6", 6],
  ["S3", "milk", "upsert 7", 2],
  ["S2", "milk", "delete", 3],
  ["S2", "juice", "upsert 15", 1],
  ["S1", "yogurt", "delete", 2],
];
const RUN_2: Input[] = [["S2", "milk", "upsert 10", 2], ["S1", "milk", "upsert 11", 5]];
const inputs = (list: Input[], first = 1) => list.map(([store, product, op, version], i) => ({ input: String(first + i), row: `${store} ${product}`, change: op, version: String(version) }));
const stock = (rows: Row[]) => rows.map((r) => ({ store: String(r[0]), product: String(r[1]), quantity: String(r[2] ?? "empty"), version: String(r[3]) }));
const quantity = (rows: Row[]) => rows.reduce((sum, r) => sum + ((r[2] as number | null) ?? 0), 0);

export function PracticeRows() {
  // The claim sheet's order: milk first within a store, as the reader meets it.
  const before = rowsOf(practice.before);
  const listed = ["S1 milk", "S1 eggs", "S2 milk", "S2 bread", "S3 milk"].map((k) => before.find((r) => key(r) === k)!);
  return (
    <>
      <Rows caption="Stock before: store, product, quantity, version" rows={stock(listed)} />
      <p>No row is marked deleted. A delete carries no quantity.</p>
      <Rows caption="Run 1, inputs 1 to 4" rows={inputs(RUN_1.slice(0, 4))} />
      <Rows caption="Run 1, inputs 5 to 7" rows={inputs(RUN_1.slice(4), 5)} />
      <Rows caption="Run 2 inputs" rows={inputs(RUN_2)} />
    </>
  );
}

export function PracticeAnswer() {
  const by = new Map<string, number[]>();
  for (const [input, outcome] of practice.run_1.outcomes as [number, string][]) by.set(outcome, [...(by.get(outcome) ?? []), input]);
  const after = rowsOf(practice.after_run_1);
  const byKey = [...after].sort((a, b) => key(a).localeCompare(key(b)));
  const live = byKey.filter((r) => !r[4]);
  const marked = byKey.filter((r) => r[4]);
  return (
    <>
      <Rows caption="Run 1 outcomes" rows={[...by].map(([outcome, list]) => ({ outcome, inputs: list.join(", ") }))} />
      <Rows caption="Live rows after run 1" rows={stock(live)} />
      <Rows caption="Rows marked deleted after run 1" rows={stock(marked)} />
      <p>
        {after.length} rows, {live.length} live, live quantity {quantity(live)} (before: {practice.before.length} rows, {quantity(rowsOf(practice.before))}). Run 2 gives {outcomes(practice.run_2.outcomes)} for its inputs, and live quantity {quantity(rowsOf(practice.after_run_2))}.
      </p>
    </>
  );
}
