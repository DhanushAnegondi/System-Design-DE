// The page's tables, all from the capture. Server side.
import { Rows } from "@/components/page/data-blocks";
import { capture, cells, count, LAYOUTS } from "./scenes";

const { practice, sized } = capture;
const n = (value: number) => value.toLocaleString("en-US");

export function Correction() {
  return (
    <>
      <Rows caption="Existing rows changed by the correction" rows={LAYOUTS.toSorted((a, b) => practice.correction[a.id].rows_changed - practice.correction[b.id].rows_changed).map((l) => ({ layout: l.label, "table written": l.table, "rows changed": String(practice.correction[l.id].rows_changed) }))} />
      <Rows caption="The result afterwards, the same in all three" rows={cells(practice.correction.star.rows, ["region", "billing period", "euros"])} />
    </>
  );
}

export function History() {
  const { at_time, today, obt_rows_rewritten_for_today } = practice.history;
  return (
    <>
      <Rows caption="Euros by region after account A1 moves to the US" rows={at_time.map(([region, euros], i) => ({ region: String(region), "at the time": String(euros), today: String(today[i][1]) }))} />
      <p>{`To show today's value from the one big table without a join, the run rewrote ${count(obt_rows_rewritten_for_today, "old row")}.`}</p>
    </>
  );
}

type Table = keyof typeof sized.tables;

export function Sizes() {
  const { after_update } = sized.correction.obt_invoice;
  // At most five rows a table: the star's own tables, then what the other two layouts add.
  const others = [...sized.layouts.snowflake, ...sized.layouts.obt].filter((name) => !sized.layouts.star.includes(name));
  const table = (caption: string, names: string[]) => (
    <Rows
      caption={caption}
      rows={(names as Table[]).map((name) => ({ table: name, rows: String(sized.tables[name].rows), "table bytes": n(sized.tables[name].relation_size), "with its key index": n(sized.tables[name].total_size) }))}
    />
  );
  return (
    <>
      {table("The star's tables after load, 300 invoices", sized.layouts.star)}
      {table("Tables only the other two layouts use", others)}
      <Rows
        caption="Each layout added up"
        rows={LAYOUTS.map((l) => ({ layout: l.label, "bytes with indexes": n(sized.layouts[l.id].reduce((sum, name) => sum + sized.tables[name as Table].total_size, 0)) }))}
      />
      <p>
        {`Read these with care: the one big table is smallest here because every table and its primary key pay a fixed page overhead, and at 300 rows that overhead dominates. After the region update below, the one big table's own pages grow to ${n(after_update.relation_size)} bytes and stay at that size after VACUUM, PostgreSQL's clean-up of old row versions.`}
      </p>
    </>
  );
}

export function Rewrite() {
  return (
    <>
    <Rows
      caption="Germany's region corrected, on 300 invoices"
      rows={(["dim_country", "dim_account", "obt_invoice"] as const).map((name) => {
        const run = sized.correction[name];
        return {
          table: name,
          "rows changed": String(run.rows_changed),
          "bytes before": n(run.before_update.relation_size),
          "after update": n(run.after_update.relation_size),
          "after VACUUM": n(run.after_vacuum.relation_size),
        };
      })}
    />
    <p>{`Before cleaning, the updates had left ${(Object.values(sized.correction)).map((run) => run.after_update.dead_tuples).join(", ")} old row versions in these tables, one for each changed row.`}</p>
    </>
  );
}
