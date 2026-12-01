// The captured statements and the rows they returned (scripts/capture_patterns.py).
import { TableCard } from "@/components/proto/tables/table-card";
import capture from "@/generated/patterns/p09.json";
import { stripSqlComments } from "@/lib/sql";

export { capture };
export const keyed = capture.keyed.deliveries;
export const commit = capture.race_commit;
export const rollback = capture.race_rollback;

/** Points a customer holds in a captured table. */
export const balance = (rows: readonly { customer_id: string; points: number }[], customer: string) =>
  rows.reduce((sum, row) => sum + (row.customer_id === customer ? row.points : 0), 0);

type Row = Record<string, string | number>;

function Rows({ caption, rows }: { caption: string; rows: Row[] }) {
  const columns = Object.keys(rows[0]).map((key) => {
    const number = typeof rows[0][key] === "number";
    return { key, label: key, kind: number ? ("number" as const) : ("text" as const), align: number ? ("right" as const) : ("left" as const) };
  });
  return (
    <figure className="mt-4 flex min-w-0 flex-col gap-2">
      <figcaption aria-hidden="true">{caption}</figcaption>
      <TableCard caption={caption} columns={columns} rows={rows} sortable={false} density="fixed" stack wrap />
    </figure>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="mt-4 rounded-md bg-plate p-3 font-mono text-mono-sm whitespace-pre-wrap">
      <code>{children}</code>
    </pre>
  );
}

const Sql = ({ file }: { file: keyof typeof capture.sql }) => <Code>{stripSqlComments(capture.sql[file]).trim()}</Code>;

export const Schema = () => <Sql file="001_schema.sql" />;

export function Keyed() {
  return (
    <>
      <Sql file="insert_keyed.sql" />
      <Rows caption="Four deliveries and what each returned" rows={keyed.map((d, i) => ({ delivery: i + 1, "key sent": d.sent.key, "rows returned": d.returned.length }))} />
      <Rows caption="The ledger afterwards" rows={capture.keyed.rows.map(({ idempotency_key, customer_id, points }) => ({ idempotency_key, customer_id, points }))} />
    </>
  );
}

export function PlainInsert() {
  const { sqlstate, message, detail } = capture.plain_insert_error;
  return <Code>{`ERROR ${sqlstate}: ${message}\nDETAIL: ${detail}`}</Code>;
}

export function Reused() {
  const empty = [keyed[2], capture.reused_key];
  return (
    <>
      <Sql file="read_key.sql" />
      <Rows
        caption="Two empty results, two answers"
        rows={empty.map((d, i) => ({ request: i ? "double points" : "retry", "points sent": d.sent.points, "points stored": d.stored![0].points, answer: d.verdict === "duplicate" ? "success" : "conflict" }))}
      />
    </>
  );
}

export function Waiting() {
  return (
    <>
      <Sql file="waiting.sql" />
      <Rows caption="Sender B while sender A has not committed" rows={commit.waiting} />
    </>
  );
}
