// The tables and SQL of the page. The wording is content/claims/g12.md; every printed statement and result is the
// DuckDB run's, and the sizes are arithmetic from assumed inputs.
import { CodeCard, Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import cases from "@/generated/quality/revenue-gate-cases.json";
import capture from "@/generated/quality/revenue-gate.json";
import { count, DROPPED, STAGED_FIRST, SUM_FIRST } from "./scenes";

const LINES_A_DAY = 2_000_000;
const RUN_MINUTES = 40;
const WINDOW_MINUTES = 300;
const PENCE = 420;
const runsIn = (minutes: number) => Math.floor(WINDOW_MINUTES / minutes);

export const Size = () => (
  <Rows
    stack={false}
    caption="Estimated, assuming 2,000,000 lines a day and 40 minutes for build, gate and publish"
    rows={[
      { quantity: "Lines a day", value: count(LINES_A_DAY) },
      { quantity: "Minutes for one run", value: String(RUN_MINUTES) },
      { quantity: "Minutes, 01:00 to 06:00", value: String(WINDOW_MINUTES) },
      { quantity: "Whole runs that fit", value: String(runsIn(RUN_MINUTES)) },
      { quantity: "Pence a day, every line 420", value: count(LINES_A_DAY * PENCE) },
    ]}
  />
);

export const FirstLoad = () => (
  <Rows
    stack={false}
    caption="The same day in the billing ledger and in the first load"
    rows={[
      { figure: "Lines", ledger: String(capture.lines), "first load": String(STAGED_FIRST) },
      { figure: "Refunds", ledger: String(DROPPED), "first load": "0" },
      { figure: "Net, pence", ledger: count(capture.net_pence), "first load": count(SUM_FIRST) },
      { figure: "Off by, pence", ledger: "0", "first load": count(SUM_FIRST - capture.net_pence) },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="What to do with a day that fails"
    rows={[
      { choice: "Hold the whole day (ours)", "right when": "the number is billed or reported", trap: "the deadline can be missed, and someone must be awake" },
      { choice: "Publish without the bad lines", "right when": "rows are independent facts and no total is read", trap: "for money the total is wrong and looks final" },
      { choice: "Labelled estimate elsewhere", "right when": "a decision cannot wait and tolerates error", trap: "it gets copied into a report unless it is clearly separate" },
      { choice: "Restate the day", "right when": "the day is still open to change", trap: "consumers must re-read and be told" },
      { choice: "Adjustment on a later day", "right when": "the period is closed to change", trap: "the old day stays as published, and the reason must be recorded" },
    ]}
  />
);

export const BillingTables = () => (
  <Rows
    caption="Billing writes"
    rows={[
      { table: "manifest_lines", "one row is": "a listed line: day, revision, line_id, currency, amount. Key: day, revision, line_id" },
      { table: "control_totals", "one row is": "a currency's line count and sum for a day and revision. Key: day, revision, currency" },
    ]}
  />
);

export const AttemptTables = () => (
  <Rows
    caption="An attempt writes"
    rows={[
      { table: "staged_lines", "one row is": "a line of one attempt: attempt_id, day, revision, line_id, kind, currency, amount" },
      { table: "gate_results", "one row is": "one check of one attempt and its failing count. Key: attempt_id, check_name" },
      { table: "approvals", "one row is": "an approver's yes for an attempt: replaces_revision, approver, reason" },
    ]}
  />
);

export const PublishTables = () => (
  <Rows
    caption="The publisher and the watch jobs write"
    rows={[
      { table: "publications", "one row is": "a day's published revision, attempt and publish_id. Key: day" },
      { table: "revenue_daily", "one row is": "a day's line count and sum in one currency, what finance reads. Key: day, currency" },
      { table: "outbox", "one row is": "a notice for consumers: publish_id, day, revision, sent_at" },
      { table: "reviews", "one row is": "a difference found after publish: day, revision, reason, opened_at" },
    ]}
  />
);

export const LineChecks = () => (
  <Rows
    caption="Checks on which lines are there"
    rows={[
      { check: "missing_lines", "fails for": "a listed line that is not in staging" },
      { check: "extra_lines", "fails for": "a staged line that is not listed" },
      { check: "repeated_lines", "fails for": "a line id stored more than once" },
    ]}
  />
);

export const TotalChecks = () => (
  <Rows
    caption="Checks on amounts and totals"
    rows={[
      { check: "changed_lines", "fails for": "a staged amount or currency that differs from the manifest" },
      { check: "sign_rule", "fails for": "a charge not above 0, a refund not below 0, or a rule that is unknown" },
      { check: "control_totals", "fails for": "a currency whose count or sum differs from its control total, or that has none" },
    ]}
  />
);

const FAULT_CASES = [
  ["First load drops the 5 refunds", cases.cases.attempt_1_drops_refunds.gate],
  ["Two amounts wrong, and they cancel", cases.cases.cancelling_errors.gate],
  ["Manifest and load both one line short", cases.cases.short_manifest.gate],
  ["One line staged in the wrong currency", cases.cases.wrong_currency.gate],
  ["One amount unknown", cases.cases.null_amount.gate],
] as const;

export const FailedChecks = () => (
  <Rows
    caption="Which checks fail for each fault"
    rows={FAULT_CASES.map(([fault, gate]) => ({
      fault,
      "failing checks": Object.entries(gate)
        .filter(([, n]) => n > 0)
        .map(([name, n]) => `${name} ${n}`)
        .join(", "),
    }))}
  />
);

const BROKEN = [
  ["Load drops a kind of line", "missing_lines and control_totals fail", "fix the join and run a new attempt"],
  ["Manifest built by the same code as the load", "the gate is green and the settlement differs later", "take the manifest and the control total from the ledger itself"],
  ["Day boundary differs between billing and the pipeline", "a few lines are missing and a few extra near midnight", "use one stated business day on both sides"],
  ["Gate job never ran", "the deadline query returns the day", "run it; the publish still refuses without six results"],
  ["Staging written after the gate", "nothing reaches readers, because the publish copies the control totals the gate matched", "only the build role inserts into staging, and a fixed load is a new attempt"],
  ["Restatements always approved", "approvals with no reason, and differences nobody read", "require the reason and a second person, and report restatements per month"],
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

export const Response = () => (
  <Rows
    caption="What to do when"
    rows={[
      { when: "The gate fails", do: "publish nothing, page the pipeline owner with the check names and counts, and keep the attempt for inspection" },
      { when: "A fault is found", do: "in the pipeline, fix it and run a new attempt of the same revision, until that revision is published; in the source, billing closes a new revision" },
      { when: "06:00 passes unpublished", do: "tell finance the state and the next update time; they see not published, never a part or a zero" },
      { when: "Finance needs a number anyway", do: "give a labelled estimate in a separate place, never in revenue_daily" },
      { when: "A difference is found after publish", do: "write a review row for the published revision, tell consumers, and restate by a new revision with approval" },
    ]}
  />
);

const difference = cases.cases.restatement_approved.difference[0] as [number, string, number, number];

export const DifferenceRows = () => (
  <Rows
    caption="What the approver sees for revision 2"
    rows={[{ "published revision": String(difference[0]), currency: difference[1], published: count(difference[2]), candidate: count(difference[3]) }]}
  />
);

export const Scale = () => (
  <Rows
    caption="Estimated, today and at 10 times the lines, with time growing in step"
    rows={[
      { quantity: "Lines a day", today: count(LINES_A_DAY), "10 times": count(LINES_A_DAY * 10) },
      { quantity: "Minutes for one run", today: String(RUN_MINUTES), "10 times": String(RUN_MINUTES * 10) },
      { quantity: "Whole runs by 06:00", today: String(runsIn(RUN_MINUTES)), "10 times": String(runsIn(RUN_MINUTES * 10)) },
      { quantity: "Pence in a day's total", today: count(LINES_A_DAY * PENCE), "10 times": count(cases.cases.ten_times.state.revenue[0][2] as number) },
    ]}
  />
);

/** A statement as the run executed it, without its comment lines (the page prints no SQL comments). */
const statement = (sql: string) => sql.replace(/^--.*\n/gm, "");

export const SchemaSql = () => <CodeCard lang="sql" caption="The tables">{statement(capture.sql.schema)}</CodeCard>;
export const GateSql = () => <CodeCard lang="sql" caption="The gate: parameters day, revision, attempt">{statement(capture.sql.gate)}</CodeCard>;
export const PublishSql = () => <CodeCard lang="sql" caption="The publish: parameters day, revision, attempt, and a publish_id that is new for every call">{statement(capture.sql.publish)}</CodeCard>;
export const DeadlineSql = () => <CodeCard lang="sql" caption="The deadline check: returns the day if nothing is published">{statement(capture.sql.deadline)}</CodeCard>;
export const DifferenceSql = () => <CodeCard lang="sql" caption="What the approver sees: parameters day, revision">{statement(capture.sql.difference)}</CodeCard>;
