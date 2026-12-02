// The decision tables, the estimate, the failures and the follow-ups. Wording is content/claims/d2.md.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { BACKFILL_DAYS, BYTES_A_RIDE, KEPT_ATTEMPTS, MINUTES_A_DAY, RIDES_A_DAY, TENFOLD_RIDES, backfillMinutes, stagingBytes } from "./rules";

const n = (value: number) => value.toLocaleString("en-US");

export const Choices = () => (
  <Rows
    caption="Four ways to publish a day"
    rows={[
      { Choice: "Block in place (dbt build)", "Right when": "No reader touches the tested table, only the models after it.", "What it does not give": "Isolation of the tested table." },
      { Choice: "Staging plus one transaction", "Right when": "One day is replaced, and staging and main share a transactional database.", "What it does not give": "A stable view across several reader queries." },
      { Choice: "Table swap", "Right when": "One writer rebuilds the whole table.", "What it does not give": "Rows written to the live table meanwhile: they stay in the old one." },
      { Choice: "Iceberg audit branch", "Right when": "The table is already Iceberg, every writer can be directed, and one publisher owns main.", "What it does not give": "Isolation of a schema change." },
    ]}
  />
);

export const Crashes = () => (
  <Rows
    caption="Where a run can stop, and what the next run does"
    rows={[
      { Crash: "While writing staging", State: "half-filled staging, main unchanged", "Next run": "new attempt; clean the old one later" },
      { Crash: "After the write, before the audit", State: "full staging, no verdict", "Next run": "new attempt, or audit that attempt: a partial staging place fails the manifest count" },
      { Crash: "After the audit, before the publish", State: "verdict, main unchanged", "Next run": "publish that attempt" },
      { Crash: "During the warehouse publish", State: "transaction not committed, main unchanged", "Next run": "run publish again" },
      { Crash: "After the commit, before the job reports success", State: "main updated", "Next run": "the revision condition stops a second publish" },
    ]}
  />
);
export function Sizes() {
  const one = stagingBytes(RIDES_A_DAY, BYTES_A_RIDE, 1);
  const kept = stagingBytes(RIDES_A_DAY, BYTES_A_RIDE, KEPT_ATTEMPTS);
  const tenfold = stagingBytes(TENFOLD_RIDES, BYTES_A_RIDE, 1);
  const minutes = backfillMinutes(BACKFILL_DAYS, MINUTES_A_DAY);
  return (
    <>
      <p>
        <strong>Estimate.</strong> Assume {n(RIDES_A_DAY)} rides a day at {BYTES_A_RIDE} bytes each, {KEPT_ATTEMPTS} failed attempts kept, and a backfill of {BACKFILL_DAYS} days through one publisher at {MINUTES_A_DAY} minutes a day.
      </p>
      <Rows
        caption="What staging and a backfill cost"
        rows={[
          { Cost: "One attempt's copy", Arithmetic: `${n(RIDES_A_DAY)} x ${BYTES_A_RIDE} = ${n(one)} bytes`, Result: `${one / 1e6} MB, before compression` },
          { Cost: "Three failed attempts kept", Arithmetic: `${n(one)} x ${KEPT_ATTEMPTS} = ${n(kept)} bytes`, Result: `${kept / 1e9} GB` },
          { Cost: "A year of days, one publisher", Arithmetic: `${BACKFILL_DAYS} x ${MINUTES_A_DAY} = ${n(minutes)} minutes`, Result: `${(minutes / 60).toFixed(1)} hours` },
        ]}
      />
      <ul>
        <li>At {n(TENFOLD_RIDES)} rides a day one attempt&apos;s copy is {tenfold / 1e9} GB.</li>
      </ul>
      <p>
        Disk is cheap to add and the wait is not: nightly loads queue behind the backfill unless it yields between days. By our judgement that wait is the first limit you meet.
      </p>
    </>
  );
}

const BROKEN = [
  [
    "A test runs after readers can see the table",
    "A consumer used a day that was later marked failed.",
    "Move the write to staging. Rerun the day and tell that consumer.",
  ],
  [
    "An empty load passes every test",
    "The published day has no rows, though the uniqueness and not-null tests passed.",
    "Compare with the manifest first. The producer resends the day as a higher revision.",
  ],
  [
    "A retry appends to the same staging place",
    "The audit finds each ride twice.",
    "Use a new staging place for each attempt.",
  ],
  [
    "A crash after the audit, before the publish",
    "The audit passed and the day is not published.",
    "Run publish again. The revision condition makes a repeat harmless.",
  ],
  [
    "An older revision publishes after a newer one",
    "Totals revert to the earlier numbers.",
    "The revision condition refuses it at step (b). On Iceberg, read main first.",
  ],
  [
    "Main moved under an audit branch",
    "Our check finds that main moved. The Java API refuses such a fast-forward; the Spark procedure's docs read here do not say.",
    "Stop. Make a new branch from current main, rewrite the day and audit again.",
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
    "We run dbt build, so bad data cannot be read.",
    "Downstream models skip when a test fails, but the tested table itself was built where its readers can reach it.",
    "Tests block it.",
  ],
  [
    "Is an audit branch a backup?",
    "No. A branch is a named reference to a snapshot, and in the docs' example it goes when snapshots are expired a week later.",
    "Yes, it is a copy.",
  ],
  [
    "Why not swap tables?",
    "It is fine for a full rebuild by one writer. Rows written to the live table after the new one was prepared stay in the old one.",
    "Swap is always atomic and safe.",
  ],
  [
    "The system has no transactions across your two tables.",
    "Name what a reader can see in between, publish a version pointer that readers filter on, or say the guarantee is not available.",
    "Run them quickly.",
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
