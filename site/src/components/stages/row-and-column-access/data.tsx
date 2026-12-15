// The lesson's tables and code cards (content/claims/p23.md). Card text is cut from the capture's own copy of the
// SQL file the PostgreSQL run executed, so nothing is retyped (W16; tests/component/row-and-column-access).
import { CodeCard, Rows } from "@/components/page/data-blocks";
import capture from "@/generated/patterns/p23.json";

const [, ...split] = capture.sql["cards.sql"].replace(/\r\n/g, "\n").split(/^-- step: (\w+)\n/m);
const SQL: Record<string, string> = {};
for (let i = 0; i < split.length; i += 2) SQL[split[i]] = split[i + 1].trimEnd();

/** Who runs each card, and what it gives. */
const CAPTIONS: Record<string, string> = {
  rollout: "Table owner or administrator: three policies and the switch commit together",
  request: "Run as ops_api: returns r1, r2, r3",
  count_per_zone: "Run as ops_api: expect only z1, 3 rides",
  column_grant: "Grants administrator: replace the table-wide SELECT with columns",
  email_refused: "Run as ops_api: refused (SQLSTATE 42501)",
  view_invoker: "Table owner or administrator: view_only, named in the zone policy, then gets 3",
  support_policy: "The mistake, with no TO: ops_api then sees 4 rides",
  support_repair: "The repair: ops_api sees 3 again, support sees r1 and r4",
  load: "Run as loader: 2 rows the first time, 0 the second",
  report_guard: "Run as a role with no BYPASSRLS: refused instead of a short count",
  totals_policy: "Table owner or administrator: the same rule on the totals table",
  publish: "Run as the report job: one transaction (needs TEMP on the database, held through PUBLIC by default)",
  rls_on: "Is row security on for each table?",
  policies: "Each policy's roles, kind and condition",
  bypassers: "Superusers, with or without the attribute, and roles with BYPASSRLS",
  owner_members: "Roles that act as the owner of each table with row security on",
  end_sessions: "Administrator: end the person's sessions",
  sessions_left: "Administrator: confirm 0 are left",
};

export function Card({ step }: { step: string }) {
  if (!SQL[step]) throw new Error(`<Card step="${step}">: no card of that name`);
  return (
    <CodeCard lang="sql" caption={CAPTIONS[step]}>
      {SQL[step]}
    </CodeCard>
  );
}

export function WhichOne() {
  const row = (have: string, use: string, not: string) => ({ "You have": have, Use: use, "It does not": not });
  return (
    <Rows
      caption="Which control to use"
      rows={[
        row("one code path only", "a WHERE filter in the app, with no other way to the table", "stop an export, a new endpoint or a SQL client that leaves it out"),
        row("a few fixed audiences", "a view per audience (different columns), with security_barrier when it also limits rows", "stretch well to one view per tenant"),
        row("a column to withhold", "column grants", "show part of a value: a query naming the column is refused"),
        row("shared table, many paths", "row policies", "bind owners, superusers, BYPASSRLS roles or constraint checks"),
        row("tenants kept apart", "a table, schema or database each, when storage or restore must be separate", "keep one migration and one query for all"),
      ]}
    />
  );
}

export function ReaderCounts() {
  const { request, view, bypass } = capture;
  const row = (reader: string, rides: number) => ({ Reader: reader, Rides: rides });
  return (
    <Rows
      stack={false}
      caption="Rides each reader got"
      rows={[
        row("API role, zone z1", request.z1.length),
        row("API role, no zone set", request.nothing.length),
        row("Owner's view, zone z1 (the fault)", view.api_definer),
        row("Same view, security_invoker", view.api_invoker),
        row("Report job (BYPASSRLS)", bypass.report),
      ]}
    />
  );
}

export function ZoneShare() {
  const [zones, perDay, days] = [200, 200_000, 365];
  const all = perDay * days;
  const n = (value: number) => value.toLocaleString("en-US");
  return (
    <p>
      Estimated, assuming {zones} zones of equal size, {n(perDay)} rides a day and {days} days kept: {n(all)} rows, of which one zone owns {n(all / zones)}, or {100 / zones}%.
    </p>
  );
}

export function PlanFixture() {
  return (
    <p>
      On a test table of 20,000 rides in 200 zones, the zone read scanned the whole table without an index that starts with <code>zone</code>, and used the index on <code>(zone, ride_id)</code> once it existed. Both returned the same {capture.plan.with_zone_index.ids.length} rides. That is one small table, not a promise about the large one.
    </p>
  );
}
