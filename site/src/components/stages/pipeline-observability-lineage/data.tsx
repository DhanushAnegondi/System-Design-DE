// The SQL, run rows, decision table, estimate, failures and follow-ups. Wording is content/claims/d6.md; the run's values are the capture's.
import { CodeCard, Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { ATTEMPTS_A_RUN, DATASETS_A_ATTEMPT, DAYS_A_YEAR, JOBS, LATE_TABLES, RUNS_A_DAY, datasetRows, pages, runRows } from "./rules";
import { incident, n, sql } from "./scenes";

type Name = keyof typeof sql;
const CAPTION: Record<Name, string> = {
  schema: "The tables the queries read",
  finish: "Finish a run: its own row, only while it is running",
  silent: "Silent runs: running, with no heartbeat for 10 minutes",
  downstream: "Everything downstream of one dataset",
  open_alert: "Open or reopen one alert for each job and day whose highest attempt failed",
  close_alert: "Close an alert once the highest attempt has succeeded",
};

/** One of the SQL files the run executed, as written; CodeCard drops its comments. */
export const Sql = ({ of }: { of: Name }) => <CodeCard lang="sql" caption={CAPTION[of]}>{sql[of]}</CodeCard>;

type Run = { run_id: string; attempt: number; status: string; finished_at: string | null; rows_out: number | null; error: string | null };
const runOf = (step: string) => {
  const found = incident.steps.find((s) => s.step === step);
  return (found && "run" in found ? found.run : undefined) as Run;
};
// An empty column is shown as "empty", never as 0 or blank: a run that did not finish has no row count.
const cell = (value: string | number | null) => (value === null ? "empty" : typeof value === "number" ? n(value) : value);

export const RunRows = () => (
  <Rows
    caption="Attempts 1 and 2 of build_rides_clean for 28 November"
    rows={[runOf("failed"), runOf("retried")].map((r) => ({
      "Run": r.run_id,
      "Status": r.status,
      "Rows out": cell(r.rows_out),
      "Error": cell(r.error),
    }))}
  />
);

export const Choices = () => (
  <Rows
    caption="Four places to look for a run's story"
    rows={[
      { Source: "Orchestrator history only", "Right when": "A few jobs in one orchestrator whose run list answers the three questions.", "Does not give": "Rows, versions or datasets." },
      { Source: "Your own run tables", "Right when": "An answer needs rows, versions or datasets.", "Does not give": "A job that never started, and readers outside the records." },
      { Source: "dbt's run_results.json", "Right when": "dbt builds the models.", "Does not give": "A model the command did not execute: only executed nodes appear." },
      { Source: "Lineage service or warehouse view", "Right when": "You want a graph across tools without writing edges.", "Does not give": "A full impact list: filter-only and deleted tables are left out." },
    ]}
  />
);

export function Sizes() {
  const runs = runRows(JOBS, RUNS_A_DAY, DAYS_A_YEAR, ATTEMPTS_A_RUN);
  const datasets = datasetRows(runs, DATASETS_A_ATTEMPT);
  const each = pages(LATE_TABLES, false);
  const grouped = pages(LATE_TABLES, true);
  return (
    <>
      <p>
        <strong>Estimate.</strong> Assume {JOBS} hourly jobs, {ATTEMPTS_A_RUN} attempts a run on average, {DATASETS_A_ATTEMPT} dataset rows an attempt, and {LATE_TABLES} tables made late by one failure.
      </p>
      <Rows
        caption="What a year of runs and one failure cost"
        rows={[
          { Item: "Run rows a year", Arithmetic: `${JOBS} x ${RUNS_A_DAY} x ${DAYS_A_YEAR} x ${ATTEMPTS_A_RUN} = ${n(runs)} rows` },
          { Item: "Dataset rows a year", Arithmetic: `${n(runs)} x ${DATASETS_A_ATTEMPT} = ${n(datasets)} rows` },
          { Item: "A page for each late table", Arithmetic: `${LATE_TABLES} + 1 for the failed job = ${each} pages` },
          { Item: "A page for the cause", Arithmetic: `one page that lists the ${LATE_TABLES} = ${grouped} page` },
        ]}
      />
    </>
  );
}

const BROKEN = [
  [
    "A worker dies mid-run",
    "The silent query lists a running row whose heartbeat stopped.",
    "Confirm the worker is gone, mark its row failed and rerun as a new attempt. The publish step must tolerate the old worker.",
  ],
  [
    "A job never starts",
    "There is no run row, and a freshness check says the data is missing.",
    "Fix the scheduler, then backfill.",
  ],
  [
    "The alert job stops",
    "Its heartbeat metric stops, and the outside alarm fires on missing data.",
    "Restart it and run the open statement, which finds the jobs that are still failed.",
  ],
  [
    "An alert is opened and the process dies before sending",
    "An open alert has an empty notified_at.",
    "Send it on the next pass. It may be sent twice.",
  ],
  [
    "A reader outside the recorded pipelines",
    "A complaint, or warehouse access logs that name a reader the downstream list does not.",
    "Record it as a consumer, and treat the list as a floor, not a ceiling.",
  ],
  [
    "Old edges from a retired job",
    "The downstream list names datasets nobody builds.",
    "Build the edges from a recent window of runs, and say which window.",
  ],
] as const;

export const Failures = () => (
  <>
    {BROKEN.map(([what, notice, repair]) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}</p>
        <p>Repair: {repair}</p>
      </Reveal>
    ))}
  </>
);

const ASKED = [
  [
    "What do you store for each run?",
    "One row per attempt, written before the work starts: job, data day, attempt, status, times, rows, code version and error, plus the datasets it reads and writes.",
    "Logs.",
  ],
  [
    "What pages someone?",
    "A problem a consumer feels and someone can act on, once for each cause.",
    "Every error.",
  ],
  [
    "Can lineage tell you who is affected?",
    "Only for what it records. Snowflake's lineage leaves out filter-only and deleted tables, so the list is a floor.",
    "Yes, the graph is complete.",
  ],
  [
    "Two alerters run. What happens?",
    "The key makes one row only where the store enforces it. On Snowflake standard tables it does not, so one alert job owns open and close and runs one pass at a time. Delivery may still repeat.",
    "The primary key handles it.",
  ],
  [
    "Who alerts when alerting is down?",
    "An outside alarm on the alert job's heartbeat metric, set to treat missing data as bad.",
    "It does not go down.",
  ],
] as const;

export const FollowUps = () => (
  <>
    {ASKED.map(([question, strong, weak]) => (
      <Reveal key={question} label={question}>
        <p>Strong: {strong}</p>
        <p>Weak: {weak}</p>
      </Reveal>
    ))}
  </>
);
