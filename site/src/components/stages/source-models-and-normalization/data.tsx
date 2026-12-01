// M1's captured statements and rows (scripts/capture_normalization.py). Server side only: the capture is large.
import { TableCard } from "@/components/proto/tables/table-card";
import schema from "@/generated/modeling/normalization-schema.json";
import capture from "@/generated/modeling/normalization.json";
import { stripSqlComments } from "@/lib/sql";

export { capture };

type Cell = string | number | boolean | null;
export const q = capture.queries;
export const cells = (rows: unknown) => rows as Cell[][];

/** A captured result as a table. `columns` are the headings a reader sees, in the order of each row. */
function Rows({ caption, columns, rows }: { caption: string; columns: string[]; rows: Cell[][] }) {
  return (
    <figure className="mt-4 flex min-w-0 flex-col gap-2">
      <figcaption aria-hidden="true">{caption}</figcaption>
      <TableCard
        caption={caption}
        columns={columns.map((key) => ({ key, label: key, kind: "text" as const, align: "left" as const }))}
        rows={rows.map((row) => Object.fromEntries(columns.map((key, i) => [key, String(row[i])])))}
        sortable={false}
        density="fixed"
        stack
        wrap
      />
    </figure>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="mt-4 rounded-md bg-plate p-3 font-mono text-mono-sm whitespace-pre-wrap">
      <code>{stripSqlComments(children).trim()}</code>
    </pre>
  );
}

export const Schema = () => <Code>{schema.sql.replace(/DROP SCHEMA[^\n]*\n(CREATE SCHEMA[^\n]*\n)(SET [^\n]*\n)/, "")}</Code>;

export function Renamed() {
  return (
    <>
      <Code>{q.update_anomaly.update.sql}</Code>
      <Rows caption="The two rides of ST-11 afterwards" columns={["ride_id", "start_station_id", "start_station_name"]} rows={cells(q.update_anomaly.after.rows)} />
    </>
  );
}

export function Failures() {
  const [member, before, kept] = cells(q.delete_loss.before.rows)[0];
  const [, after, still] = cells(q.delete_loss.after.rows)[0];
  const [station, name, rides] = cells(q.insert_gap.check.rows)[0];
  return (
    <>
      <Rows
        caption="Adding a station with no ride yet"
        columns={["where you insert", "result"]}
        rows={[
          ["ride_sheet", `refused: SQLSTATE ${q.insert_gap.sheet.sqlstate} on ${q.insert_gap.sheet.column}`],
          ["stations", `${station} ${name} stored, ${rides} rides`],
        ]}
      />
      <Rows
        caption={`Deleting the only ride of member ${member}`}
        columns={["rows for that member", "before", "after"]}
        rows={[["on the sheet", before, after], ["in members", kept, still]]}
      />
    </>
  );
}

export function Rules() {
  const state = (r: object) => ("sqlstate" in r ? `refused, SQLSTATE ${r.sqlstate}` : "accepted");
  return (
    <Rows
      caption="What the six tables accept and refuse"
      columns={["tried", "result"]}
      rows={[
        ["insert an open ride", state(q.ride_checks.open_ride)],
        ["insert a closed ride with no fare", state(q.ride_checks.missing_fare)],
        ["insert a ride that ends when it starts", state(q.ride_checks.ends_at_start)],
        ["delete a station that rides point to", state(q.restrict.referenced)],
        ["delete a station nothing points to", state(q.restrict.unreferenced)],
      ]}
    />
  );
}

export function Revenue() {
  return (
    <>
      <Code>{q.revenue_3nf.sql}</Code>
      <Rows caption="Completed rides by the start station's zone today" columns={["zone_id", "rides", "fare"]} rows={cells(q.revenue_3nf.rows)} />
    </>
  );
}

export function NameJoin() {
  const [repeated, first] = cells(q.name_join_repeats.rows)[0];
  const right = cells(q.revenue_3nf.rows);
  const wrong = cells(q.name_join.rows);
  return (
    <>
      <Code>{q.name_join.sql}</Code>
      <Rows
        caption={`Joined on the name: ${repeated} rides counted more than once, the first is ${first}`}
        columns={["zone_id", "rides", "rides by name", "fare", "fare by name"]}
        rows={right.map(([zone, rides, fare], i) => [zone, rides, wrong[i][1], fare, wrong[i][2]])}
      />
    </>
  );
}

export const RenameCost = () => (
  <p>{`In the run, renaming ST-11 changed ${q.rename_rowcount.sheet.row_count} sheet rows against ${q.rename_rowcount.stations.row_count} row in stations.`}</p>
);

export function Load() {
  const walk = capture.load_walk;
  const find = (rows: unknown, id: string) => cells(rows).find((r) => r[0] === id)!;
  const gone = find(walk.source_delete.rows, "ST-12");
  const back = find(walk.added_again.rows, "ST-12");
  return (
    <Rows
      caption="One load of dim_station, tried five ways"
      columns={["case", "what the run showed"]}
      rows={[
        ["first run", `${walk.first_run.rows.length} rows, one per source station`],
        ["same source again", `${walk.rerun.rows.length} rows, same values`],
        ["stopped between the two steps", `ST-01 still reads ${find(walk.crash.rows, "ST-01")[1]}; the rerun writes ${find(walk.crash_rerun.rows, "ST-01")[1]}`],
        ["station deleted at the source", `${gone[0]} kept as ${gone[1]}, in_source ${gone[4]}`],
        ["same ID added again", `${back[0]} reads ${back[1]}, in_source ${back[4]}`],
      ]}
    />
  );
}
