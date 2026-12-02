// The tables and numbers the lesson names, read from the simulation (scripts/capture_patterns.py p17).
// The practice steps are the claim sheet's own, worked here by the code under them.
import { Rows } from "@/components/page/data-blocks";
import { Simulated } from "@/components/proto/readouts/simulated";
import { capture, minutes, STEPS } from "./scenes";

const totals = (t: Record<string, number | undefined>) => Object.entries(t).map(([station, n]) => `${station} ${n}`).join(", ");
const said: Record<string, string> = { applied: "applied", duplicate: "duplicate", crashed: "crashed", stale: "stale, refused", conflict: "conflict, held" };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const Steps = () => (
  <Rows
    caption="The five steps of one ride day"
    rows={STEPS.map((s) => ({ step: `${s.id}, ${minutes(s.id)} min`, reads: s.reads, stores: s.stores }))}
  />
);

export function Failures() {
  const cost = (c: { repeated_minutes: number; emails: number }) => `${c.repeated_minutes} min, ${plural(c.emails, "email")}`;
  return (
    <>
      <Simulated />
      <Rows
        caption="Rerun cost by failing step"
        rows={capture.failures.map((f) => ({ "fails in": f.fail_at === "report" ? "report, after the send" : f.fail_at, "one task": cost(f.one_task), "five tasks": cost(f.five_tasks) }))}
      />
    </>
  );
}

const CASES: Record<string, string> = {
  run_v1: "first run, input 1",
  same_v1_again: "same input 1 again",
  crash_before_commit_v2: "input 2, dies before commit",
  rerun_v2: "input 2 again",
  retry_after_commit_v2: "retry after the commit",
  older_version_new_attempt: "a new attempt with input 1",
  v2_other_content: "input 2 with other rows",
  older_attempt_same_v2: "an older attempt, input 2",
};
const row = (c: (typeof capture.cases)[number]) => ({ "what arrives": CASES[c.case], answer: said[c.result], "totals after": totals(c.totals) });

export const Published = () => (
  <>
    <Simulated />
    <Rows caption="Retries and a newer input" rows={capture.cases.slice(0, 5).map(row)} />
  </>
);

export function Refused() {
  const { race } = capture;
  return (
    <>
      <Simulated />
      <Rows caption="Late and mismatched writes" rows={capture.cases.slice(5).map((c) => ({ "what arrives": CASES[c.case], answer: said[c.result] }))} />
      <p>
        Two writers at once: A reads for input 2, then B reads and commits input 3. When A tries to commit, the stored row has moved, so A reads again and is refused as {race.a_reread}. So version {race.version} stays: {totals(race.totals)}.
      </p>
    </>
  );
}

const FIX: Record<string, string> = {
  fixed_code_same_fix_number: "fixed code, not raised",
  stopped_before_commit: "raised, dies early",
  older_input_new_attempt: "raised, but input 1",
  fixed_rerun: "raised, rerun",
  late_old_attempt: "old attempt, late",
  newer_input_old_fix_number: "input 3, old number",
  same_rows_fix_number_2: "raised again, same rows",
};
const AFTER: Record<string, string> = {
  old_code_run: "old code",
  fixed_rerun: "fixed rerun",
  same_rows_fix_number_2: "same rows",
};

const fixRow = (f: (typeof capture.fix.cases)[number]) => ({ "what arrives": FIX[f.case], answer: said[f.result], "fix number": String(f.fix), "totals after": totals(f.totals) });

export const FixRerun = () => (
  <>
    <Simulated />
    <Rows caption="A rerun after a code fix" rows={capture.fix.cases.slice(0, 4).map(fixRow)} />
    <Rows caption="What arrives after the fix" rows={capture.fix.cases.slice(4).map(fixRow)} />
    <Rows
      caption="What totals and the report receive"
      rows={capture.fix.downstream.map((d) => ({ after: AFTER[d.after], "facts version": String(d.facts_version), totals: said[d.totals_answer], "report version": String(d.report_version), emails: String(d.emails) }))}
    />
  </>
);
const MAIL: Record<string, string> = {
  retry_after_record: "retry after the send was recorded",
  crash_before_record_service_checks_key: "died before recording; service checks the key",
  crash_before_record_no_key_check: "died before recording; no key check",
  changed_report_new_version: "changed report, new version",
};

export const Mails = () => (
  <>
    <Simulated />
    <Rows caption="Report emails by case" rows={capture.mail.map((m) => ({ case: MAIL[m.case], "emails sent": String(m.emails) }))} />
  </>
);

export function Sizes() {
  const e = capture.estimate;
  const fromFacts = e.repeat_facts_on_at_5x / 5;
  const window = e.total_minutes + e.slack_at_1x;
  const line = (label: string, times: number) => {
    const spare = window - times * e.total_minutes;
    return { data: label, "full run": `${times * e.total_minutes} min`, "at 07:00": spare >= 0 ? `${spare} min to spare` : `${-spare} min late`, "rerun from facts": `${times * fromFacts} min` };
  };
  return (
    <>
      <p>Estimated, assuming a start at 01:00, the report due at 07:00 and every step growing in step with the data.</p>
      <Rows caption="The nightly run as data grows" rows={[line("today", 1), line("5 times", 5), line("10 times", 10)]} />
      <p>
        Retries use up the window too. Estimated, assuming the facts step fails at its end on every try, 2 retries, a 300 second wait and no scheduling delay: you hear of the final failure {e.final_failure_minutes} minutes after the step first started.
      </p>
    </>
  );
}

// Practice: A to E from the claim sheet, started 02:00, due 03:30, one retry after 5 minutes, C fails once.
const PRACTICE = [12, 8, 25, 5, 2];
const START = 2 * 60;
const DUE = 3 * 60 + 30;
const RETRY = 5;
const clock = (t: number) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
const through = (n: number) => START + PRACTICE.slice(0, n).reduce((sum, m) => sum + m, 0);

export const PracticeSteps = () => (
  <Rows
    caption="Practice run"
    rows={["A pull", "B clean", "C join", "D totals", "E send invoices"].map((step, i) => ({ step, minutes: String(PRACTICE[i]) }))}
  />
);

export function PracticeAnswer({ only }: { only: 1 | 2 | 3 | 4 | 5 }) {
  const failed = through(3);
  const again = failed + RETRY;
  if (only === 1) {
    const done = again + PRACTICE[2] + PRACTICE[3] + PRACTICE[4];
    return (
      <p>
        A ends {clock(through(1))}, B {clock(through(2))}, and C fails at {clock(failed)}. The retry runs {clock(again)} to {clock(again + PRACTICE[2])}, D ends {clock(again + PRACTICE[2] + PRACTICE[3])} and E {clock(done)}: on time, with {DUE - done} minutes to spare.
      </p>
    );
  }
  if (only === 2) {
    const all = through(PRACTICE.length) - START;
    return (
      <p>
        It still fails at {clock(failed)}, restarts at {clock(again)} and needs all {all} minutes: {clock(again + all)}, {again + all - DUE} minutes late.
      </p>
    );
  }
  if (only === 3) {
    return (
      <p>
        Fix B and deploy it. Raise B&apos;s fix number for the affected days, then clear B with Downstream: B, C, D and E. Invoices are keyed by customer, ride day and invoice version, at the mail service and in the sent log. An unchanged invoice keeps its version and is not sent again; a changed one gets a new version and goes out marked as a correction.
      </p>
    );
  }
  if (only === 4) {
    return <p>Invoices 1 to 39 are skipped from the log. Number 40 is sent again unless the mail service refuses its repeated key, because the log only knows about sends that were recorded.</p>;
  }
  return <p>A check at the moment of writing: each attempt takes an attempt number before it reads, and a lower number than the newest is refused. The input version alone does not refuse it, because both attempts read the same version.</p>;
}
