// The tables and sentences the lesson names, read from the capture (scripts/capture_patterns.py p10).
import { Code, Rows } from "@/components/page/data-blocks";
import { capture } from "./scenes";

const { s1, s2, s4, s5, s6, s7, kafka, estimate } = capture;
const { k1, k2, k3, k4, k5 } = kafka;

const list = (values: string[]) => values.join(", ");
const offsets = (records: (number | string)[][]) => records.map(([offset]) => offset);
const values = (records: (number | string)[][]) => list(records.map(([, value]) => String(value)));

const charges = (found: unknown[]) => (found.length ? `${found.length} charges` : "none");
const total = (found: number[][]) => (found.length ? `${found[0][0]} for ${found[0][1]} charges` : "none");

export const TwoReads = () => (
  <Rows
    caption="A report that reads on both sides of the commit"
    rows={([["Read Committed", s7.read_committed], ["Repeatable Read", s7.repeatable_read]] as const).map(([level, read]) => ({
      "isolation level": level,
      "charges, read first": charges(read.charges),
      "total, read after": total(read.total),
    }))}
  />
);

/** The run record statement as the job ran it, with named placeholders in plain form. */
export function KeyedStep() {
  const sql = capture.sql["steps.sql"].split("-- step: record_run\n")[1].split("\n\n")[0];
  return <Code>{sql.replace(/%\((\w+)\)s/g, ":$1")}</Code>;
}

export const SecondRun = () => (
  <>
    <Rows
      caption="A second run for the same night"
      rows={[
        { "second run": "same rows again", answer: s5.again },
        { "second run": "c3 is 175", answer: s5.changed },
        { "second run": "same rows, first still open", answer: `waits, then ${s6.second}` },
      ]}
    />
    <p>
      After the first run, the repeat and the changed input, the night holds {s5.charges} charges and a total of {s5.total[0][0]}. In a separate test, the second job showed a {s6.waiting[0].toLowerCase()} wait while the first was open.
    </p>
  </>
);

export function ReadPosition() {
  return (
    <>
      <Rows
        caption="The committed read position"
        rows={[
          { step: `${k4.first.input[0]} processed and committed`, "committed offset": String(k4.first.committed) },
          { step: `${k4.aborted.input[0]} processed, then aborted`, "committed offset": String(k4.aborted.committed) },
          { step: `${k4.after_seek.input[0]} processed again, committed`, "committed offset": String(k4.retried.committed) },
        ]}
      />
      <p>
        After the abort the consumer&apos;s own position was {k4.aborted.position}, already past {k4.aborted.input[0]}. We set it back to {k4.aborted.committed} and it read {k4.after_seek.input[0]} again.
      </p>
      <p>
        On the output topic a <code>read_committed</code> consumer gets {list(k4.outputs.read_committed)}, while a <code>read_uncommitted</code> one gets {list(k4.outputs.read_uncommitted)}. A consumer of the same group, started afterwards, was given {k4.restarted_consumer.length === 0 ? "no input again" : "input again"}.
      </p>
    </>
  );
}

export function WhatKafkaRuns({ only }: { only: "both" | "open" | "fenced" }) {
  if (only === "both") {
    return (
      <p>
        We committed one transaction that wrote r1 to two topics, and aborted one that wrote r2 to both. A <code>read_committed</code> consumer was given {list(k2.read_committed.receipts)} from both topics. A <code>read_uncommitted</code> one was given {list(k2.read_uncommitted.receipts)} from both.
      </p>
    );
  }
  if (only === "open") {
    return (
      <p>
        Producer A wrote x1 and left its transaction open, then another producer wrote x2 without a transaction. The <code>read_committed</code> consumer was given {k3.while_open.read_committed.length ? list(k3.while_open.read_committed) : "nothing, not even x2"}, while the <code>read_uncommitted</code> one was given {list(k3.while_open.read_uncommitted)}. After A committed, the <code>read_committed</code> consumer was given {list(k3.after_commit.read_committed)}.
      </p>
    );
  }
  return (
    <p>
      Producer A wrote {list(k5.read_uncommitted)} and stayed open, then a second producer started with the same id. A&apos;s commit failed with the client error <code>{k5.error}</code>, and a <code>read_committed</code> consumer was given {k5.read_committed.length ? list(k5.read_committed) : "nothing"}.
    </p>
  );
}

export const Estimate = () => (
  <p>
    Estimated, assuming 1,000,000 charges written at 20,000 rows a second: the night&apos;s transaction is open about {estimate.open_seconds} s, and the report keeps showing the previous bill for that time.
  </p>
);

export function PracticeAnswer({ only }: { only: 1 | 2 | 3 | 4 | 5 | 6 }) {
  if (only === 1) return <p>{s1.charges} charges stay. In one transaction, {s2.after_rollback.charges}.</p>;
  if (only === 2) {
    return <p>{s5.charges}. Without the run record, {s4.charges}, because the table in this question has no unique key on the ride.</p>;
  }
  if (only === 3) {
    return <p>Refused: the night is the same and the input hash is not. The stored total of {s5.total[0][0]} stays.</p>;
  }
  if (only === 4) {
    return (
      <p>
        <code>read_committed</code>: {values(k1.read_committed)}. <code>read_uncommitted</code>: {values(k1.read_uncommitted)}.
      </p>
    );
  }
  if (only === 5) {
    const kept = offsets(k1.read_committed);
    const all = offsets(k1.read_uncommitted).map(Number);
    const markers = Array.from({ length: all[all.length - 1] }, (_, i) => i).filter((i) => !all.includes(i));
    return (
      <p>
        {kept.slice(0, -1).join(", ")} and {kept[kept.length - 1]}. Offsets {markers.join(" and ")} hold the commit and abort markers, and {all.filter((o) => !kept.includes(o)).join(" and ")} the aborted records.
      </p>
    );
  }
  return <p>The inputs of the aborted transaction are skipped. Set the position back to the committed offset, the one saved with the first input, before reading on.</p>;
}
