// The page's tables and statements, all from the capture. Server side.
import { Code, Rows } from "@/components/page/data-blocks";
import { capture, plan, type Query } from "./scenes";

type Result = (string | number)[][];
const result = (query: Query) => plan(query, "monthly").rows as Result;
const total = (rows: Result, column: number) => rows.reduce((sum, row) => sum + Number(row[column]), 0);

// How often each reader asks is assumed; the rides behind each answer are counted from the captured rows.
export function Queries() {
  return (
    <Rows
      caption="The queries to lay the table out for"
      rows={[
        { query: "operations: stations on one day", filter: "one day of started_at", "how often (assumed)": "daily", "rides in the answer": String(total(result("W1"), 1)) },
        { query: "finance: revenue by plan", filter: "one month of started_at", "how often (assumed)": "monthly", "rides in the answer": String(total(result("W2"), 1)) },
        { query: "support: newest rides of a rider", filter: "member_key", "how often (assumed)": "all day", "rides in the answer": String(result("W3").length) },
        { query: "all-time rides per station", filter: "none", "how often (assumed)": "now and then", "rides in the answer": String(total(result("W4"), 1)) },
      ]}
    />
  );
}

const SPELLINGS: [Query, string][] = [["W2", "range on started_at"], ["W2f", "to_char on started_at"], ["W2d", "month from dim_date"]];
const where = (query: Query) => capture.queries[query].sql.split("\n").find((line) => line.startsWith("WHERE"))!;

export function Spellings() {
  return (
    <>
      <Code>{SPELLINGS.map(([query]) => where(query)).join("\n\n")}</Code>
      <Rows
        caption="June written three ways"
        rows={SPELLINGS.map(([query, written]) => ({
          written,
          "months read": String(plan(query, "monthly").partitions.length),
          "buffers, monthly": String(plan(query, "monthly").buffers),
          "buffers, one table": String(plan(query, "plain").buffers),
        }))}
      />
    </>
  );
}

export function Refused() {
  const { sql, error, detail } = capture.no_partition;
  return <Code>{`${sql};\n\nERROR: ${error}\nDETAIL: ${detail}`}</Code>;
}

export function Repeated() {
  const { plain, monthly } = capture.duplicate_id;
  return (
    <>
      <p>One table, keyed on the ride ID:</p>
      <Code>{`${plain.sql};\n\nERROR: ${plain.error}\nDETAIL: ${plain.detail}`}</Code>
      <p>The same ride ID, loaded into the monthly table:</p>
      <Code>{`${monthly.sql};`}</Code>
      <p>{`It is accepted, and the table now holds ${monthly.rows_for_id} rows for ride r165.`}</p>
    </>
  );
}

const MESSAGES: Record<string, string> = {
  v1: "v1, June",
  v2_moves_to_july: "v2, start moves to July",
  v2_again: "v2 again",
  v2_other_fare: "v2 with fare 9.00",
  v1_old: "v1 again, late",
  v3_delete: "v3 delete",
  v2_after_delete: "v2 after the delete",
  v4_rolled_back: "v4, crash before commit",
};

const stored = (rows: (string | number)[][]) =>
  rows.map(([, version, started, fare]) => `v${version}, ${String(started).slice(0, 16)}, ${fare}`).join("; ") || "no row";

/** The loader statements for one captured message, with the values in place of the %(name)s placeholders. */
function filled(step: string) {
  const message: Record<string, unknown> = { is_deleted: false, ...capture.loader.find((l) => l.step === step)!.message };
  const sql = capture.sql["loader.sql"];
  return ["upsert_key", "delete_old", "insert_ride"]
    .map((name) => `${sql.split(`-- step: ${name}\n`)[1].split("-- step:")[0].trim()};`)
    .join("\n\n")
    .replace(/%\((\w+)\)s/g, (_, name) => (typeof message[name] === "string" ? `'${message[name]}'` : String(message[name])));
}

export function Loader() {
  const rows = capture.loader.map((l) => ({
    message: MESSAGES[l.step],
    outcome: l.outcome,
    "ride rows": stored(l.fct_rows as (string | number)[][]),
    "key row": `v${l.key[0]} ${l.key[1] ? "deleted" : "live"}`,
  }));
  return (
    <>
      <p>The statements for the second message, the correction that moves ride r900 into July:</p>
      <Code>{filled("v2_moves_to_july")}</Code>
      <Rows caption="New and repeated messages" rows={rows.slice(0, 4)} />
      <Rows caption="Old, deleted and crashed messages" rows={rows.slice(4)} />
    </>
  );
}
