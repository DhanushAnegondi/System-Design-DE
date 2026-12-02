// The statements and rows the lesson shows, from the captured run (content/claims/b4.md).
import { CodeCard, Rows as Table } from "@/components/page/data-blocks";
import { stripSqlComments } from "@/lib/sql";
import { capture, RAW, rejects, rowsOf, totals } from "./scenes";

type Files = typeof capture.sql;
const step = (file: keyof Files, name: string) => stripSqlComments(capture.sql[file].split(`-- step: ${name}\n`)[1].split("-- step:")[0]).trim();
const sql = (caption: string, code: string) => <CodeCard lang="sql" caption={caption}>{code}</CodeCard>;

export const NaiveSql = () => sql("The naive load: cast and add up", step("cases.sql", "naive_cast"));
export const ValidateSql = () => sql("Step 1, validate: give each bad row a reason", step("validate.sql", "create"));
export const CleanSql = () => sql("Step 2, clean, drop repeats, hold clashes", step("clean.sql", "create"));
export const JoinSql = () => sql("Step 3, join: keep every accepted ride", step("join.sql", "create"));
export const AggregateSql = () => sql("Step 4, aggregate: one row per station", step("aggregate.sql", "create"));
export const ChecksSql = () => sql("The checks: any failure stops the load", step("checks.sql", "check"));
export const PublishSql = () => (
  <>
    {sql("First: lock the day, then copy it", `${step("publish.sql", "lock")}\n\n${step("publish.sql", "copy")}`)}
    {sql("Last: replace the day in three tables", step("publish.sql", "write"))}
  </>
);

export const RawRows = () => (
  <>
    {[RAW.slice(0, 4), RAW.slice(4)].map((part) => (
      <Table
        key={part[0].row}
        stack={false}
        caption={`Rows ${part[0].row} to ${part.at(-1)!.row}, as sent`}
        rows={part.map((r) => ({ row: String(r.row), ride: r.ride, station: `"${r.station}"`, fare: r.fare ? `"${r.fare}"` : "empty" }))}
      />
    ))}
  </>
);

export const NaiveError = () => (
  <p>
    PostgreSQL stops with <code>{capture.naive_cast.message}</code>. One bad value, and nobody gets a number.
  </p>
);

export const Rejected = () => (
  <Table stack={false} caption="Set aside by validate" rows={rejects.map(([row, ride, reason]) => ({ row: String(row), ride: String(ride), reason: String(reason) }))} />
);

export function JoinOutcomes() {
  const left = rowsOf(capture.main.join)[0].slice(2);
  const cases = [
    ["Left join", left],
    ["Inner join", rowsOf(capture.inner_join)[0]],
    ["s2 listed twice", rowsOf(capture.duplicate_station.join)[0].slice(2)],
  ] as const;
  return <Table stack={false} caption="The same four accepted rides, joined three ways" rows={cases.map(([join, [rows, money]]) => ({ join, rows: String(rows), money: String(money) }))} />;
}

export const Totals = () => (
  <Table stack={false} caption="Revenue for 8 March" rows={totals.map(([, station, rides, revenue]) => ({ station: String(station), rides: String(rides), revenue: String(revenue) }))} />
);

export function Held() {
  const [raw, rejected, , repeats, held, accepted] = capture.conflict.counts[0];
  const money = rowsOf(capture.conflict.join)[0][3];
  const fares = rowsOf(capture.conflict.after.held).map((r) => r[2]).join(" and ");
  return (
    <p>
      Add a ninth row: ride r1 again, with fare 9.00. Now both versions of r1 ({fares}) go to the held table. The count becomes {raw} = {rejected} rejected + {repeats} repeat + {held} held + {accepted} accepted, and the total is {money}.
    </p>
  );
}

const fmt = (n: number) => n.toLocaleString("en-US");

export function Sizing() {
  // Assumed inputs, then arithmetic: decimal units.
  const [rows, bytes, days] = [2_000_000, 200, 730];
  const daily = rows * bytes;
  return (
    <p>
      Estimated, assuming {fmt(rows)} raw rows a day of {bytes} bytes: {daily / 1e6} MB a day, and {Math.round((daily * days) / 1e9)} GB for two years of days. A load for one day needs to work on the first number, not the second, as long as the database can find that day without reading the rest.
    </p>
  );
}
