// The captured rows and statements (scripts/capture_saas.py). Every table holds at most five rows (MI-1).
import { TableCard } from "@/components/proto/tables/table-card";
import sql from "@/generated/modeling/saas-sql.json";
import { stripSqlComments } from "@/lib/sql";
import { accountId, capture, day, query, versions } from "./scenes";

type Cell = string | number;

function Rows({ caption, columns, rows }: { caption: string; columns: string[]; rows: Cell[][] }) {
  return (
    <figure className="mt-4 flex min-w-0 flex-col gap-2">
      <figcaption aria-hidden="true">{caption}</figcaption>
      <TableCard
        caption={caption}
        columns={columns.map((label) => ({ key: label, label, kind: "text" as const, align: "left" as const }))}
        rows={rows.map((row, i) => ({ key: i, ...Object.fromEntries(columns.map((c, j) => [c, row[j]])) }))}
        sortable={false} density="fixed" stack wrap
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

/** One CREATE TABLE statement of a committed loader file. */
const table = (file: string, name: string) => file.match(new RegExp(`CREATE TABLE saas\\.${name} \\([\\s\\S]*?\\n\\);`))![0];
/** One "-- step: name" statement of a committed loader file. */
const statement = (file: string, name: string) => file.split(`-- step: ${name}\n`)[1].split("-- step:")[0];
const lf = (text: string) => text.replaceAll("\r\n", "\n");

export const KeyMapSql = () => <Code>{["account_registry", "key_map"].map((name) => table(lf(sql.identity), name)).join("\n")}</Code>;
export const VersionSql = () => <Code>{table(lf(sql.dimension), "dim_account")}</Code>;
export const MapInsertSql = () => <Code>{statement(lf(sql.identity), "map")}</Code>;
export const DrillSql = () => <Code>{capture.queries.drill_across.sql}</Code>;

export function Clash() {
  return <Rows caption="The same raw ID, 1001, in both systems" columns={["system", "source key", "account ID"]} rows={query("source_clash") as Cell[][]} />;
}

export function Versions() {
  return <Rows caption={`Versions of account ID ${accountId}`} columns={["row key", "valid from", "valid to", "country"]} rows={versions.map((v) => [v.key, v.from, v.to, v.country])} />;
}

export function Review() {
  return <Rows caption="Records queued for review" columns={["system", "source key", "reason"]} rows={capture.queries.matching.review} />;
}

export function Lookups() {
  const names = { late_old: "older than the change", boundary: "exactly on the change", gap: "no version covers it", overlap: "two versions cover it" } as const;
  return (
    <Rows
      caption="Which version a fact got"
      columns={["event time", "outcome", "row key"]}
      rows={(Object.keys(names) as (keyof typeof names)[]).map((k) => [names[k], capture.time_lookup[k].outcome, capture.time_lookup[k].account_key ?? "none"])}
    />
  );
}

export function Early() {
  const { late_before, same_period } = capture.inferred;
  const keys = [late_before.account_key, same_period.filled_key];
  return (
    <Rows
      caption="Billing 7018 after its profile arrived"
      columns={["row key", "valid from", "valid to", "name"]}
      rows={same_period.versions.map(([from, to, inferred, name], i) => [keys[i], day(from), day(to), inferred ? "unknown, inferred" : String(name)])}
    />
  );
}

export function Reruns() {
  const { rerun, same_input_new_batch, conflicts } = capture.identity;
  return (
    <Rows
      caption="Reruns and disagreements"
      columns={["what is sent", "outcome", "what changes"]}
      rows={[
        ["the same batch again", rerun.unchanged ? "stored outcomes returned" : "applied", `nothing; ${rerun.outcomes_returned} outcomes come back`],
        ["the same input in a new batch", same_input_new_batch.outcomes[0], "no link or version"],
        [`the same account at revision ${conflicts.higher_revision.revision}`, conflicts.higher_revision.outcome, `stored revision becomes ${conflicts.higher_revision.revision}`],
        ["a lower revision afterwards", conflicts.stale.outcome, "revision kept"],
        ["that revision with other content", conflicts.same_revision.outcome, "revision kept"],
      ]}
    />
  );
}

const PROCESSES = [
  ["fct_plan_change", "Plan change", "one change"],
  ["fct_seat_change", "Seat change", "one change"],
  ["fct_invoice", "Invoicing", "one invoice or credit note, one plan"],
  ["fct_mrr_month", "Month-end MRR", "one account per month end"],
] as const;

export function BusMatrix() {
  const keys = query("bus_matrix") as string[][];
  const cell = (fact: string, dimension: string) => {
    const roles = keys.filter((r) => r[0] === fact && r[2] === dimension).map((r) => r[4].replace("_", " "));
    // "previous plan" reads before "new plan".
    return roles.sort((a, b) => Number(a.startsWith("new")) - Number(b.startsWith("new"))).join(", ") || "none";
  };
  return (
    <Rows
      caption="Bus matrix: processes by dimension"
      columns={["process", "one row is", "date", "account", "plan"]}
      rows={PROCESSES.map(([fact, name, grain]) => [name, grain, cell(fact, "dim_date"), cell(fact, "dim_account"), cell(fact, "dim_plan")])}
    />
  );
}

export function Roles() {
  const role = (rows: string, column: string) => (query(rows as "bus_matrix") as string[][]).find((r) => r[1] === column)![4];
  return (
    <Rows
      caption="Plan roles read from the catalog"
      columns={["foreign-key column", "role declared", "after a deliberate swap"]}
      rows={["previous_plan_key", "new_plan_key"].map((c) => [c, role("bus_matrix", c), role("bus_matrix_swapped", c)])}
    />
  );
}

export function Mrr() {
  const mrr = query("mrr") as [string, number, number, string, string, string, number][];
  const july = mrr.filter((r) => ["1001", "1002", "1003"].includes(r[0]) && r[1] === 20260731);
  const months = mrr.filter((r) => r[0] === "1001").map((r) => r[3]);
  const summed = query("mrr_sum_wrong").find((r) => r[0] === "1001")![1] as string;
  return (
    <>
      <Rows
        caption="Month-end MRR for July by app account"
        columns={["app account", "billing", "seats x price (EUR)", "MRR (EUR)"]}
        rows={july.map(([app, , seats, eur, plan, price]) => [app, plan === "annual" ? "annual" : "monthly", plan === "annual" ? `${seats} x ${price} / 12` : `${seats} x ${price}`, eur])}
      />
      <p className="mt-4">A tie rounds away from zero: 1 seat at an annual price of 100.02 is 8.335, and the run stored {capture.tie}.</p>
      <Rows caption="App account 1001 over three month ends" columns={["31 Jul", "31 Aug", "30 Sep", "added up (wrong)"]} rows={[[...months, summed]]} />
    </>
  );
}

const MONTH: Record<number, string> = { 20260731: "31 Jul", 20260831: "31 Aug", 20260930: "30 Sep" };
type Drill = [string | null, number, string | null, number | null, string, string | null, number | null];

export function DrillAcross() {
  const all = query("drill_across") as Drill[];
  const pick = ([["1001", 20260731], ["1001", 20260930], ["1002", 20260731], ["1003", 20260731]] as const).map(([app, month]) => all.find((r) => r[0] === app && r[1] === month)!);
  // The invoice on the Unknown row: no account ID at all.
  pick.push(all.find((r) => r[6] === null)!);
  return (
    <Rows
      caption="Billed EUR per month-end active seat by app account"
      columns={["app account, month", "billed EUR", "seats", "status", "per seat"]}
      rows={pick.map(([app, month, billed, seats, status, ratio]) => [`${app ?? "no account ID"}, ${MONTH[month]}`, billed ?? "none", seats ?? "none", status, ratio ?? "none"])}
    />
  );
}

export function WrongJoin() {
  const { per_account, per_invoice } = capture.queries.drill_across_broken as { per_account: [string, number, string][]; per_invoice: [string, string, number, string][] };
  const right = (app: string) => (query("drill_across") as Drill[]).find((r) => r[0] === app && r[1] === 20260731)![2]!;
  return (
    <>
      <Rows caption="July by app account, wrong join and right total" columns={["app account", "joined rows", "wrong net EUR", "right net EUR"]} rows={per_account.map(([app, n, net]) => [app, n, net, right(app)])} />
      <Rows
        caption="The same join, invoice by invoice"
        columns={["invoice", "its amount", "counted as"]}
        // Each invoice is repeated once per joined row, so its amount is the joined sum over that count.
        rows={per_invoice.map(([, invoice, n, amount]) => [invoice, (Number(amount) / n).toFixed(2), amount])}
      />
    </>
  );
}

const ACCOUNTS = 50_000;
const CHANGES = 2;

export function Estimate() {
  const total = (ACCOUNTS + ACCOUNTS * CHANGES).toLocaleString("en-US");
  const n = ACCOUNTS.toLocaleString("en-US");
  return (
    <p className="mt-4">
      <strong>Estimated size.</strong> Assume {n} accounts, one version each, exactly {CHANGES} version-creating changes each in a year and no new accounts. The versions kept are {n} + {n} x {CHANGES} = {total} rows.
    </p>
  );
}
