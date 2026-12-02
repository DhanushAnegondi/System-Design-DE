// The lesson's tables and code cards (content/claims/h4.md). Plans, the three queries, estimates and counts are read
// from the capture; the other statements are the ones in sql/h4 (tests/component/sql-execution-performance).
import { CodeCard, Rows } from "@/components/page/data-blocks";
import capture from "@/generated/patterns/h4.json";
import type { PlanJson } from "./scenes";

const n = (value: number) => value.toLocaleString("en-US");
const money = (value: string) => Number(value).toLocaleString("en-US", { minimumFractionDigits: 2 });
const EXPLAIN = "EXPLAIN (ANALYZE, BUFFERS, TIMING OFF, SUMMARY OFF)";
const asJson = (plan: unknown) => plan as PlanJson;

/** The first node under the top that names a table: the scan a one-table query reads with. */
function scanOf(plan: PlanJson): PlanJson {
  return plan["Relation Name"] ? plan : scanOf(plan.Plans![0]);
}

const sql = (lines: string[]) => lines.map((line) => `${line};`).join("\n");

export const ReportSql = () => (
  <CodeCard lang="sql" caption="The report, with its plan asked for">{`${capture.k3.sql};`}</CodeCard>
);

export const LoadEndSql = () => (
  <CodeCard lang="sql" caption="The load's last step">{sql(["ANALYZE stations, rides, payments"])}</CodeCard>
);

export const JoinSql = () => (
  <CodeCard lang="sql" caption="All rides at one station, with their payments">{`${capture.k2.default.sql};`}</CodeCard>
);

export const ForcedLoop = () => (
  <CodeCard lang="sql" caption="Force the other join in its own connection, then close it">
    {[sql(["SET enable_hashjoin = off", "SET enable_mergejoin = off"]), `${capture.k2.forced.sql};`].join("\n")}
  </CodeCard>
);

export const CorrelatedSql = () => (
  <CodeCard lang="sql" caption="Create once, as a migration; repeat only the ANALYZE">
    {sql(["CREATE STATISTICS rides_station_city (dependencies) ON station_id, city FROM rides", "ANALYZE rides"])}
  </CodeCard>
);

export const PreparedSql = () => (
  <CodeCard lang="sql" caption="Planned two ways: run in its own connection, then close it">
    {sql([
      "PREPARE by_station (int) AS SELECT count(*), sum(fare) FROM rides WHERE station_id = $1",
      "SET plan_cache_mode = force_generic_plan",
      `${EXPLAIN}\nEXECUTE by_station (1)`,
      `${EXPLAIN}\nEXECUTE by_station (7)`,
      "SET plan_cache_mode = force_custom_plan",
      `${EXPLAIN}\nEXECUTE by_station (1)`,
      `${EXPLAIN}\nEXECUTE by_station (7)`,
    ])}
  </CodeCard>
);

export const MemorySql = () => (
  <CodeCard lang="sql" caption="More memory for one job: its own connection, then close it">
    {sql(["SET work_mem = '64MB'", capture.k5.sort["64MB"].sql])}
  </CodeCard>
);

export const RollbackSql = () => (
  <CodeCard lang="sql" caption="On a test copy: get an update's plan, then roll back">
    {sql(["BEGIN", `${EXPLAIN}\nUPDATE rides SET fare = fare + 1`, "ROLLBACK"])}
  </CodeCard>
);

export const PlanBefore = () => <CodeCard lang="text" caption="Before ANALYZE">{capture.k3.plan_text}</CodeCard>;
export const PlanAfter = () => <CodeCard lang="text" caption="After ANALYZE">{capture.k4.plan_text}</CodeCard>;
export const ForcedPlan = () => <CodeCard lang="text" caption="The forced nested loop">{capture.k2.forced.plan_text}</CodeCard>;

export function Scans() {
  const common = new Map(capture.k1.most_common as [string, number][]);
  const row = (label: string, station: "1" | "7") => {
    const scan = scanOf(asJson(capture.k1[`station_${station}`].plan_json));
    return { Station: label, Rides: n(scan["Actual Rows"]), Share: `${Number((common.get(station)! * 100).toFixed(2))}%`, Scan: scan["Node Type"] };
  };
  return <Rows stack={false} caption="Two stations, one index" rows={[row("1, the hub", "1"), row("7", "7")]} />;
}

export function Correlated() {
  const row = (city: "c7" | "c1") => {
    const { before, after } = capture.k6[city];
    return {
      City: city,
      Before: n(asJson(before.plan_json)["Plan Rows"]),
      After: n(asJson(after.plan_json)["Plan Rows"]),
      Actual: n(asJson(after.plan_json)["Actual Rows"]),
    };
  };
  return <Rows stack={false} caption="Estimated rows, station 7 filtered by city" rows={[row("c7"), row("c1")]} />;
}

export function Prepared() {
  const scan = (mode: "generic" | "custom", station: "1" | "7") => scanOf(asJson(capture.k7[mode][station].plan_json));
  const row = (plan: string, mode: "generic" | "custom", key: "Plan Rows" | "Actual Rows") => ({
    Plan: plan,
    "Station 1": n(scan(mode, "1")[key]),
    "Station 7": n(scan(mode, "7")[key]),
  });
  return (
    <Rows
      stack={false}
      caption="Estimated and actual rides for one prepared statement"
      rows={[row("generic", "generic", "Plan Rows"), row("custom", "custom", "Plan Rows"), row("actual", "custom", "Actual Rows")]}
    />
  );
}

export function Spill() {
  const sort = (size: "64kB" | "64MB") => {
    const [, method, where, kb] = capture.k5.sort[size].plan_text.match(/Sort Method: (.+?)\s+(Disk|Memory): (\d+)kB/)!;
    return `${method}, ${n(Number(kb))}kB ${where === "Disk" ? "on disk" : "in memory"}`;
  };
  const batches = (size: "64kB" | "64MB") => {
    const count = Number(capture.k5.join[size].plan_text.match(/Batches: (\d+)/)![1]);
    return `${count} ${count === 1 ? "batch" : "batches"}`;
  };
  return (
    <Rows
      caption="Small and large work_mem"
      rows={[
        { Step: "Sort all rides", "64kB": sort("64kB"), "64MB": sort("64MB") },
        { Step: "Hash join rides, payments", "64kB": batches("64kB"), "64MB": batches("64MB") },
      ]}
    />
  );
}

export function Rollback() {
  const row = (table: string, run: { before: string; after: string }) => ({ Table: table, "Total before": money(run.before), "Total after": money(run.after) });
  return <Rows caption="Total of all fares, with and without ROLLBACK" rows={[row("rides, rolled back", capture.k8.rolled_back), row("a copy, not rolled back", capture.k8.copy)]} />;
}

export function Failures() {
  const row = (broke: string, notice: string, repair: string) => ({ Break: broke, "How you notice": notice, "How you repair": repair });
  return (
    <Rows
      caption="What breaks"
      rows={[
        row("A load lands and the statistics are old", "the estimate is far below the actual rows for the new data", "ANALYZE as the last load step; running it again changes statistics, not rows"),
        row("A partitioned table gets poor plans", "the parent table was never analyzed", "schedule ANALYZE on the parent"),
        row("A sort or hash spills", "a disk sort or more than one batch; an entry in the temporary file log", "feed it fewer rows first, then raise work_mem on that job's own connection"),
        row("One prepared plan for a skewed column", "the hub value is planned with an estimate meant for an average value", "compare both plans; force a custom one for that job only if the generic plan causes a problem worth replanning"),
      ]}
    />
  );
}
