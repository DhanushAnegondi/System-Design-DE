// The tables and SQL of the page. The wording is content/claims/g14.md; every printed statement and result is the DuckDB
// run's, and the sizes are arithmetic from assumed inputs.
import { CodeCard, Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import cases from "@/generated/observability/at-500-cases.json";
import night from "@/generated/observability/at-500.json";
import { ATTEMPTS, DAILY, HOURLY, lateNotices, mayBeLate, pages, periodsADay, PIPELINES, runRowsAYear, share, TIER_ONE } from "./rules";
import { clock, count } from "./scenes";

const PER_DAY = periodsADay(HOURLY, DAILY);
const TEN = 10;

export const Size = () => (
  <Rows
    caption="Estimated, assuming 400 hourly and 100 daily pipelines, 1.1 attempts a period, 1 period in 200 late and 60 pipelines at page tier 1"
    rows={[
      { quantity: "Periods due a day", value: count(PER_DAY) },
      { quantity: "Periods due a year", value: count(PER_DAY * 365) },
      { quantity: "Run rows a year", value: count(runRowsAYear(PER_DAY, ATTEMPTS)) },
      { quantity: "Late periods a day, one cause each", value: String(lateNotices(PER_DAY)) },
      { quantity: "Of those, paging a day", value: `about ${Math.round(pages(lateNotices(PER_DAY), TIER_ONE, PIPELINES))}` },
    ]}
  />
);

export const Scale = () => (
  <Rows
    caption="Estimated, at 500 and at 5,000 pipelines with the same shares"
    rows={[
      { quantity: "Periods due a day", "500 pipelines": count(PER_DAY), "5,000 pipelines": count(PER_DAY * TEN) },
      { quantity: "Run rows a year", "500 pipelines": count(runRowsAYear(PER_DAY, ATTEMPTS)), "5,000 pipelines": count(runRowsAYear(PER_DAY * TEN, ATTEMPTS)) },
      { quantity: "Late periods a day", "500 pipelines": String(lateNotices(PER_DAY)), "5,000 pipelines": String(lateNotices(PER_DAY * TEN)) },
      { quantity: "Paging a day", "500 pipelines": `about ${Math.round(pages(lateNotices(PER_DAY), TIER_ONE, PIPELINES))}`, "5,000 pipelines": `about ${Math.round(pages(lateNotices(PER_DAY * TEN), TIER_ONE * TEN, PIPELINES * TEN))}` },
    ]}
  />
);

const HOURLY_30_DAYS = 24 * 30;
const DAILY_30_DAYS = 30;
const row = (pipeline: string, periods: number, late: number) => ({ pipeline, periods, "on time needed": periods - late, "may be late": late });

export const Slo = () => (
  <Rows
    caption="Estimated: what a 30 day window allows"
    rows={[
      row("Hourly, 99%", HOURLY_30_DAYS, mayBeLate(HOURLY_30_DAYS, 0.99)),
      row("Daily, 99%", DAILY_30_DAYS, mayBeLate(DAILY_30_DAYS, 0.99)),
      row(`Daily, 29 of 30 (${share(29, 30)})`, DAILY_30_DAYS, 1),
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="Where the alerts come from"
    rows={[
      { choice: "Orchestrator alerts", "right when": "one orchestrator runs everything and few dependencies cross it", "does not give": "periods and dependencies across tools" },
      { choice: "Central tables with SQL (ours)", "right when": "many teams and tools share consumers", "does not give": "free upkeep: every pipeline must report and register" },
      { choice: "A metrics monitor with alarms", "right when": "signals are rates and levels, and the monitor already pages you", "does not give": "the story per data period unless you model it" },
      { choice: "A bought observability tool", "right when": "it covers your tools and the team cannot run this", "does not give": "your own definition of delivered; check what its lineage leaves out" },
    ]}
  />
);

export const RoutingChoices = () => (
  <Rows
    caption="Who is paged"
    rows={[
      { choice: "By everything that depends on it (ours)", "right when": "a warning before the important deadline is worth extra pages", "does not give": "fewer pages" },
      { choice: "Only when a tier 1 pipeline is itself late", "right when": "deadlines leave enough time to repair afterwards", "does not give": "an early warning" },
    ]}
  />
);

export const Tables = () => (
  <Rows
    caption="The tables of the registry and the run database"
    rows={[
      { table: "pipelines", "one row is": "a pipeline: team, tier, period, due_after, active, page_tier. Key: pipeline_id" },
      { table: "dependencies", "one row is": "an edge: the downstream reads the upstream's same span. Key: upstream_id, downstream_id" },
      { table: "expectations", "one row is": "a period a pipeline owes: period_start, period_end, due_at, delivered_at, waived_at, waived_by, waive_reason. Key: pipeline_id, period_start, period_end" },
      { table: "runs", "one row is": "an attempt at one period, with its status and times, as in observability and lineage" },
      { table: "alerts", "one row is": "a root: page_tier, since, opened_at, notified_at, closed_at, close_reason. Key: pipeline_id" },
    ]}
  />
);

const [root] = night.at_0530.roots;
export const RootsRow = () => (
  <Rows
    caption={`The roots query at ${clock(night.timeline[5].as_of)}: ${night.at_0530.late_periods} late periods in ${night.at_0530.late_pipelines} pipelines return one row`}
    rows={[{ root: root.pipeline_id, team: root.team, "page tier": root.page_tier, since: clock(root.since), "late periods": root.late_periods }]}
  />
);

const minutes = (from: string, to: string) => Math.round((Date.parse(to.replace(" ", "T")) - Date.parse(from.replace(" ", "T"))) / 60000);
const [afterDelivery, held, over] = night.recovery.passes;

export const Hold = () => (
  <Rows
    caption="The passes after rides_raw delivers at 05:40, with the 30 minute hold"
    rows={[
      { pass: `${clock(afterDelivery.as_of)}, ${minutes(night.recovery.delivered_at, afterDelivery.as_of)} minute after`, roots: afterDelivery.roots.length, result: "the alert for rides_raw closes as recovered" },
      { pass: `${clock(held.as_of)}, ${minutes(night.recovery.delivered_at, held.as_of)} minutes after`, roots: held.roots.length, result: "nothing is sent" },
      { pass: `${clock(over.as_of)}, ${minutes(night.recovery.delivered_at, over.as_of)} minutes after`, roots: over.roots.length, result: `${over.alerts_opened.length} alerts open, and fares_hourly pages finance` },
      { pass: `${clock(afterDelivery.as_of)} with no hold`, roots: night.recovery.without_hold_roots, result: "12 alerts open at once, before any dependent could re-run" },
    ]}
  />
);

export const Cases = () => (
  <Rows
    caption="What the run shows for the edge cases"
    rows={[
      { case: `A cycle of ${cases.cycle.members.join(", ")}`, result: "each member is listed once, page tiers are still written, and a cycle of late pipelines has no root" },
      { case: "The generator run twice for the same time", result: `${cases.generator_rerun.first_run_rows} rows, then ${cases.generator_rerun.rerun_rows}; an hour later ${cases.generator_rerun.an_hour_later_rows}` },
      { case: "The generator stopped, last row due 48 hours after", result: "none listed at 35 hours, listed from 36 hours" },
      { case: "A daily pipeline after an hourly one", result: "due 6 hours or 20 minutes after its day ends: no row, and 20 minutes is the equal case; due 10 minutes after its day ends: the edge is listed" },
      { case: "The partial index in the run", result: cases.partial_index.printed_index_error },
    ]}
  />
);

const BROKEN = [
  ["Generator stops", "it stays green while written rows last; the evaluator's unwatched query pages for a pipeline 12 hours before its last written row is due, 36 hours after the stop when rows end 48 hours ahead", "restart it; after a stop over 48 hours, run it from the first day of the gap to create the missing past periods, then set delivered_at on each from the finished run rows of that period before the next pass judges the gap, because a mark for a period with no row changed nothing"],
  ["Evaluator stops", "its heartbeat metric goes missing in the outside monitor", "restart it; the next pass finds every late period still undelivered"],
  ["New pipeline never registered", "a consumer complains", "compare the scheduler's job list with the registry daily"],
  ["Missing dependency edge", "one outage opens several alerts, and the page tier is too low", "add the edge, then recompute the page tier"],
  ["Downstream broke on its own while upstream is also late", "it stays hidden until upstream recovers and 30 minutes pass, then shows as a root", "on recovery, read the pass after the catch-up window, and do not close the incident on the root alone"],
  ["Pipeline set inactive to silence it", "the active count falls", "require a reason and an owner, and list inactive ones that still have consumers; before setting one active again, delete its undelivered rows from earlier days, and set it active just after midnight or run today's earlier periods first, because the generator writes every period of the current day"],
] as const;

export const Faults = () => (
  <>
    {BROKEN.map(([what, notice, repair]) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}.</p>
        <p>Repair: {repair}.</p>
      </Reveal>
    ))}
  </>
);

/** A statement as the run executed it, without its comment lines (the page prints no SQL comments). */
const statement = (sql: string) => sql.replace(/^--.*\n/gm, "");
const sql = night.sql;

export const SchemaSql = () => <CodeCard lang="sql" caption="The tables">{statement(sql.schema)}</CodeCard>;
export const PartialIndexSql = () => <CodeCard lang="sql" caption="The index the production store adds">{statement(sql.partial_index_pg)}</CodeCard>;
export const DeliverSql = () => <CodeCard lang="sql" caption="Mark delivery, in the transaction that finishes a published run">{statement(sql.deliver)}</CodeCard>;
export const GenerateSql = () => <CodeCard lang="sql" caption="The generator, each run">{statement(sql.generate)}</CodeCard>;
export const PageTierSql = () => <CodeCard lang="sql" caption="Page tier, written by the registry deploy job">{statement(sql.page_tier)}</CodeCard>;
export const RootsSql = () => <CodeCard lang="sql" caption="Roots, each pass">{statement(sql.roots)}</CodeCard>;
export const SloSql = () => <CodeCard lang="sql" caption="Objective report, 30 days">{statement(sql.slo)}</CodeCard>;
export const UnwatchedSql = () => <CodeCard lang="sql" caption="Pipelines with no expectation more than 12 hours ahead">{statement(sql.unwatched)}</CodeCard>;
export const CyclesSql = () => <CodeCard lang="sql" caption="Cycles in the proposed registry">{statement(sql.cycles)}</CodeCard>;
export const DeadlineSql = () => <CodeCard lang="sql" caption="The deadline rule on the proposed registry">{statement(sql.deadlines)}</CodeCard>

