// Stream rows: the simulation of the documented behaviour (scripts/simulate_streams.py), not Snowflake.
// Database rows: one PostgreSQL run (scripts/capture_cdc_methods.py). Server side only.
import { Code, Rows } from "@/components/page/data-blocks";
import methods from "@/generated/cdc/methods.json";
import streams from "@/generated/cdc/streams.json";
import { stripSqlComments } from "@/lib/sql";
import { CasePicker } from "./cases";
import type { Moment } from "./stage";
import { Simulated } from "@/components/proto/readouts/simulated";

export { methods };

type Cell = string | number | boolean | null;
const list = (rows: unknown) => rows as Cell[][];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** A claim the data no longer supports stops the build instead of being printed. */
function holds(what: string, ok: boolean) {
  if (!ok) throw new Error(`change data capture page: the data no longer shows that ${what}`);
}

const { orders, change_log: log } = streams;
export const records = list(orders.run2.stream) as [number, string, number, "INSERT" | "DELETE", boolean][];
const current = (rows: unknown) => list(rows) as [number, string, number, number][];
const history = (rows: unknown) => list(rows) as [number, string, number, string, string | null][];
export const steps = list(orders.run2.source_steps) as [at: string, op: string, id: number, status: string | null][];

/** What the app did to each order between run 1 and run 2, in words. */
export const done: [id: number, words: string][] = [4821, 4822, 4823, 4824, 4825].map((id) => {
  const words = steps
    .filter((s) => s[2] === id)
    .map(([, op, , status], i) => `${i ? "then " : ""}${op === "insert" ? "added" : op === "delete" ? "deleted" : status}`);
  return [id, words.join(", ") || "no change"];
});

const streamRow = (r: Cell[]) => ({ order_id: String(r[0]), status: String(r[1]), amount: String(r[2]), METADATA$ACTION: String(r[3]), METADATA$ISUPDATE: String(r[4]).toUpperCase() });
const currentRow = ([id, status, amount, version]: Cell[]) => ({ order_id: String(id), status: String(status), amount: String(amount), source_version: String(version) });
/** Orders whose run-2 records are a DELETE alone: their history version closes at the run time. */
const gone = records.filter(([id, , , action]) => action === "DELETE" && !records.some((r) => r[0] === id && r[3] === "INSERT")).map((r) => r[0]);
const historyRow = ([id, status, amount, from, to]: Cell[]) => ({
  order_id: String(id),
  status: String(status),
  amount: String(amount),
  valid_from: String(from),
  valid_to: to === null ? "open" : gone.includes(Number(id)) ? `${to} (run time)` : String(to),
});

export const Records = () => (
  <>
    <Simulated />
    <Rows caption="What the stream returns at 09:20" rows={records.map(streamRow)} />
  </>
);

export const Targets = () => (
  <>
    <Simulated />
    <Rows caption="orders_current after run 2" rows={current(orders.run2.after.current).map(currentRow)} />
    <Rows caption="orders_history after run 2" rows={history(orders.run2.after.history).map(historyRow)} />
  </>
);

export function Consume() {
  const { filtered_dml: f, run1 } = orders;
  holds("a SELECT leaves the stream as it was", same(run1.first_select, run1.second_select));
  return <><Simulated /><p>{`A statement whose filter matched nothing wrote ${f.rows_written} rows, and the stream then returned ${f.after.length} records.`}</p></>;
}

export function Edges() {
  const { delete_reinsert: again, a_b_a: back, duplicate_key: twice, late_reinsert: late } = orders;
  holds("a row stamped before the close is kept out of history", late.after.history.length === 1 && late.after.rejected.length === 1 && late.after.current.length === 1);
  holds("a delete and reinsert leaves one history row", again.after.history.length === 1 && again.stream.length === 2);
  holds("there and back leaves one history row", back.after.history.length === 1);
  holds("a duplicate key stops the run", String(twice.error).includes("4821") && twice.after.current.length === 0);
  return (
    <>
    <Simulated />
    <ul>
      <li>If order 4821 is deleted and added again between two runs, the stream shows a DELETE and an INSERT. The current table keeps the new row. The history does not record the deletion, and equal status and amount add no row.</li>
      <li>A status that goes new, paid, new between two runs leaves one history row.</li>
      <li>By our check, two source rows for order 4821 stop the run before it writes anything.</li>
      <li>{`Order ${late.after.rejected[0][0]} is deleted, the 09:20 run closes its history, and a row stamped ${late.after.rejected[0][3]} adds it again. The current table takes the row; history stays closed and the row goes to history_rejected.`}</li>
    </ul>
    </>
  );
}

export function Cases() {
  const { run2, run3_failed: failed, run3: next, rerun_empty: rerun } = orders;
  holds("a failed run writes nothing", same(failed.after.current, run2.after.current) && same(failed.after.history, run2.after.history));
  holds("a failed run leaves the records waiting", failed.after.stream.length > 0 && same(failed.after.stream, failed.stream));
  holds("a rerun changes nothing", rerun.stream.length === 0 && same(rerun.after.current, next.after.current) && same(rerun.after.history, next.after.history));

  const words = (r: { order_id: number; op: string; status: string; source_version: number }) => `${r.order_id} ${r.op === "delete" ? "delete" : r.status} v${r.source_version}`;
  const stored = (rows: unknown, id: number) => {
    const row = list(rows).find((r) => r[0] === id);
    return row ? `${row[3] ? "deleted" : row[1]} v${row[2]}` : "no row";
  };
  const back = list(log.hard_delete.runs.at(-1)!.rows).find((r) => r[0] === 4822)!;
  holds("a hard delete lets an old change return", back[3] === false && back[2] === 1);
  holds("two contents for one version stop the run", String(log.tie_in_batch.error).includes("two contents"));
  holds("a later equal version is ignored and listed", list(log.tie_later.rows)[0][1] === "paid" && log.tie_later.conflicts_in_log.length === 1);
  holds("an unseen delete is stored marked", list(log.unseen_delete.rows)[0][3] === true);

  return (
    <>
    <Simulated />
    <CasePicker
      cases={[
        {
          value: "failed",
          label: "Failed run",
          before: ["Run 3 at 09:30 stopped after the first MERGE, so the transaction rolled back: both tables and the bookmark stayed. The app then marked 4823 shipped, and run 4 at 09:35 read from the old bookmark."],
          tables: [
            { caption: "What the stream returns at 09:35", rows: list(next.stream).map(streamRow) },
            { caption: "orders_current after 09:35", rows: current(next.after.current).map(currentRow) },
            { caption: "History of order 4823", rows: history(next.after.history).filter((r) => r[0] === 4823).map(historyRow) },
          ],
          after: ["The paid status from 09:25 is in neither table: the later run is not a replay of the failed one."],
        },
        {
          value: "again",
          label: "Run again",
          before: [`We call the procedure again by hand at ${rerun.run_at}: it found ${rerun.stream.length} records, and no row in either table changed. The bookmark had already moved, in the same commit as the writes.`, "A scheduled run is skipped instead when the gate answers false."],
          tables: [],
          after: [],
        },
        {
          value: "late",
          label: "Late change",
          before: [
            "This case uses shape B, the change log. The apply step keeps the highest position per order, shown as v1, v2, and writes only a higher one than it has stored. A delete stays as a marked row that keeps its position.",
            "Before run 1 both orders are new, at version 1.",
          ],
          tables: [
            {
              caption: "Change log, one batch per run",
              rows: log.marked.runs.map((run, i) => ({ run: `run ${i + 1}`, arrives: run.batch.map(words).join(", "), "order 4821": stored(run.rows, 4821), "order 4822": stored(run.rows, 4822) })),
            },
          ],
          after: [
            `With a real DELETE in place of the mark, the last run found no row, and 4822 came back as ${back[1]} v${back[2]}.`,
            "A first record that is a delete, for an order never seen, is stored marked.",
            "An order and version with two contents in the same batch stops the run. If the second arrives in a later batch the MERGE ignores it, and a check query over the log lists the pair.",
          ],
        },
      ]}
    />
    </>
  );
}

export function RetryAnswer() {
  const { run3: next, rerun_empty: rerun } = orders;
  const row = current(next.after.current).find((r) => r[0] === 4823)!;
  return <><Simulated /><p>{`4823 ends as ${row[1]}, version ${row[3]}, with ${next.after.history.length} history rows in all. Its paid state is not recorded. The extra run reads ${rerun.stream.length} records.`}</p></>;
}

export function LateAnswer() {
  const [one, two] = list(log.marked.runs.at(-1)!.rows);
  return <><Simulated /><p>{`Run 1 applies version 3. Run 2 ignores the resent version 2 and marks the other order deleted. Run 3 ignores version 1. The end state is ${one[0]} ${one[1]} v${one[2]} and ${two[0]} ${two[3] ? "deleted" : two[1]} v${two[2]}.`}</p></>;
}

export const SetupSql = () => (
  <Code>{`CREATE STREAM raw.orders_changes
  ON TABLE raw.orders
  SHOW_INITIAL_ROWS = TRUE;`}</Code>
);

export const ProcedureSql = () => (
  <Code>{`CREATE PROCEDURE apply_orders()
RETURNS VARCHAR
LANGUAGE SQL
AS $$
DECLARE
  run_at TIMESTAMP_NTZ;
  bad_ids NUMBER;
  bad_input EXCEPTION (-20001, 'Empty or repeated order id');
BEGIN
  BEGIN TRANSACTION;
  run_at := SYSDATE();

  SELECT COUNT(*) INTO :bad_ids FROM (
    SELECT order_id FROM raw.orders_changes
    GROUP BY order_id, METADATA$ACTION
    HAVING order_id IS NULL OR COUNT(*) > 1);
  IF (bad_ids > 0) THEN
    RAISE bad_input;
  END IF;

  MERGE INTO orders_current t
  USING (
    SELECT * FROM raw.orders_changes
    QUALIFY ROW_NUMBER() OVER (PARTITION BY order_id
      ORDER BY IFF(METADATA$ACTION = 'INSERT', 0, 1)) = 1) s
    ON t.order_id = s.order_id
  WHEN MATCHED AND s.METADATA$ACTION = 'DELETE' THEN DELETE
  WHEN MATCHED THEN UPDATE SET status = s.status,
    amount = s.amount, source_version = s.source_version
  WHEN NOT MATCHED AND s.METADATA$ACTION = 'INSERT' THEN
    INSERT (order_id, status, amount, source_version)
    VALUES (s.order_id, s.status, s.amount, s.source_version);

  INSERT INTO history_rejected
    (order_id, status, amount, changed_at, run_at)
  SELECT s.order_id, s.status, s.amount, s.changed_at, :run_at
  FROM raw.orders_changes s
  LEFT JOIN orders_history o
    ON o.order_id = s.order_id AND o.is_current
  LEFT JOIN (
    SELECT order_id, MAX(valid_to) AS closed_at
    FROM orders_history GROUP BY order_id) c
    ON c.order_id = s.order_id
  WHERE s.METADATA$ACTION = 'INSERT' AND (
    s.changed_at IS NULL
    OR (o.order_id IS NOT NULL
      AND (o.status IS DISTINCT FROM s.status
        OR o.amount IS DISTINCT FROM s.amount)
      AND s.changed_at <= o.valid_from)
    OR (o.order_id IS NULL AND s.changed_at < c.closed_at));

  MERGE INTO orders_history h
  USING (
    SELECT * FROM raw.orders_changes
    WHERE order_id NOT IN (
      SELECT order_id FROM history_rejected WHERE run_at = :run_at)
    QUALIFY ROW_NUMBER() OVER (PARTITION BY order_id
      ORDER BY IFF(METADATA$ACTION = 'INSERT', 0, 1)) = 1) s
    ON h.order_id = s.order_id AND h.is_current
  WHEN MATCHED AND (s.METADATA$ACTION = 'DELETE'
      OR h.status IS DISTINCT FROM s.status
      OR h.amount IS DISTINCT FROM s.amount) THEN
    UPDATE SET is_current = FALSE,
      valid_to = IFF(s.METADATA$ACTION = 'INSERT',
                     s.changed_at, :run_at);

  INSERT INTO orders_history
    (order_id, status, amount, valid_from, valid_to, is_current)
  SELECT s.order_id, s.status, s.amount, s.changed_at, NULL, TRUE
  FROM (
    SELECT * FROM raw.orders_changes
    WHERE order_id NOT IN (
      SELECT order_id FROM history_rejected WHERE run_at = :run_at)
    QUALIFY ROW_NUMBER() OVER (PARTITION BY order_id
      ORDER BY IFF(METADATA$ACTION = 'INSERT', 0, 1)) = 1) s
  WHERE s.METADATA$ACTION = 'INSERT' AND NOT EXISTS (
    SELECT 1 FROM orders_history h
    WHERE h.order_id = s.order_id AND h.is_current);

  COMMIT;
  RETURN 'applied';
END;
$$;`}</Code>
);

export const TaskSql = () => (
  <Code>{`CREATE TASK apply_orders
  WAREHOUSE = etl_wh
  SCHEDULE = '5 MINUTES'
  WHEN SYSTEM$STREAM_HAS_DATA('raw.orders_changes')
AS CALL apply_orders();

ALTER TASK apply_orders RESUME;`}</Code>
);

export const ReplaySql = () => (
  <>
    <p>For the window from 09:00 to 09:20 UTC on 1 July 2026, first the bounded net change, then a stream to catch up.</p>
    <Code>{`SELECT * FROM raw.orders
  CHANGES(INFORMATION => DEFAULT)
  AT(TIMESTAMP => '2026-07-01 09:00:00 +0000'::TIMESTAMP_TZ)
  END(TIMESTAMP => '2026-07-01 09:20:00 +0000'::TIMESTAMP_TZ);

CREATE STREAM raw.orders_replay
  ON TABLE raw.orders
  AT(TIMESTAMP => '2026-07-01 09:00:00 +0000'::TIMESTAMP_TZ);`}</Code>
  </>
);

const watermarkSql = methods.sql["watermark.sql"].replaceAll("\r\n", "\n");
const step = (name: string) => stripSqlComments(watermarkSql.split(`-- step: ${name}\n`)[1].split("-- step:")[0]).replaceAll("%(since)s", ":watermark").trim();

export const WatermarkSql = () => <Code>{`${step("extract")}\n\n${step("extract_overlap")}`}</Code>;

export function Watermark() {
  const w = methods.watermark;
  const state = (rows: unknown, id: Cell, none: string) => {
    const row = list(rows).find((r) => r[0] === id);
    return row ? `${row[1]} v${row[3]}` : none;
  };
  holds("the second extract returns only the updated order", w.second_extract.length === 1 && w.second_extract[0][0] === 4821);
  return (
    <>
      <Rows
        caption="Source table and warehouse copy after the second extract"
        rows={list(w.target).map(([id]) => ({ order: String(id), "source table": state(w.source, id, "deleted"), "the copy": state(w.target, id, "no row") }))}
      />
      <p>{`The second extract returned ${w.second_extract.length} row. It never returned 4821 as paid, and it said nothing about the deleted order, which the copy still holds.`}</p>
    </>
  );
}

export function LateCommit() {
  const l = methods.late_commit;
  const ids = (rows: unknown) => list(rows).map((r) => r[0]).join(", ") || "nothing";
  return (
    <Rows
      caption="A row stamped 10:00:00 that commits after the read"
      rows={[
        { extract: "while 4824 is not committed", returned: ids(l.extract_while_open) },
        { extract: "next, above the new mark", returned: ids(l.next_extract) },
        { extract: "again, from 5 seconds earlier", returned: ids(l.overlap_extract) },
      ]}
    />
  );
}

const change = /: (INSERT|UPDATE|DELETE): order_id\[integer\]:(\d+)(?: status\[text\]:'(\w+)')?/;
export const logged = methods.logical.peek_first.flatMap((line) => {
  const found = change.exec(line);
  return found ? [{ op: found[1], id: found[2], status: found[3] ?? "" }] : [];
});

export function LogLines() {
  return (
    <Rows
      caption="Changes read from the log, per order, in order"
      rows={[...new Set(logged.map((c) => c.id))].map((id) => ({
        order: id,
        "log entries": logged.filter((c) => c.id === id).map((c) => `${c.op} ${c.status}`.trim()).join(", "),
      }))}
    />
  );
}

export function LogReads() {
  const l = methods.logical;
  holds("peek does not consume and get does", same(l.peek_first, l.peek_second) && same(l.peek_first, l.get_first) && l.get_second.length === 0);
  return <p>In the run, two peeks returned the same lines; the first get returned them and the second returned none.</p>;
}

export const WhenToUse = () => (
  <Rows
    caption="When to use each setup (our guidance)"
    rows={[
      { setup: "Stream and task", "use when": "the changing data is already a Snowflake table", "not when": "you need every value of a row that is updated in place" },
      { setup: "Watermark extract", "use when": "you can only query the source, it stamps updates, and hard deletes do not happen or are handled apart", "not when": "you need deletes or every change" },
      { setup: "Log-based capture", "use when": "you need deletes and each logged change, and may configure the database", "not when": "you cannot reach the log, or nobody watches the storage it holds" },
      { setup: "Full reload", "use when": "the table is small and copying it each run is cheap", "not when": "the table is large or history matters" },
    ]}
  />
);

const words = ([id, status]: Cell[]) => `${id} ${status}`;
const record = ([id, status, , action, isUpdate]: Cell[]) => `${id} ${status} ${action}${isUpdate ? ", update" : ""}`;

/** The walkthrough's five states: before the first step, then one per step. */
export function moments(): Moment[] {
  const { run1, run2 } = orders;
  const seeded = list(run1.after.current).map(([id, status]) => `${id} ${status}`);
  const initial = [...seeded, "4824 not there yet", "4825 not there yet"];
  const after = done.map(([id, said]) => `${id} ${said}`);
  const one = { current: list(run1.after.current).map(words), history: run1.after.history.length, bookmark: "bookmark: run 1, 09:00" };
  return [
    { source: initial, stream: list(run1.stream).map(record), current: [], history: 0, bookmark: "bookmark: at stream creation" },
    { source: initial, stream: [], ...one },
    { source: after, stream: [], ...one },
    { source: after, stream: list(run2.stream).map(record), ...one },
    { source: after, stream: [], current: list(run2.after.current).map(words), history: run2.after.history.length, bookmark: "bookmark: run 2, 09:20" },
  ];
}
