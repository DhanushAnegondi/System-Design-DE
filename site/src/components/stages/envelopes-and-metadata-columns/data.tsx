// The tables and sentences the lesson names, read from the capture (scripts/capture_patterns.py p13).
import { Code, Rows } from "@/components/page/data-blocks";
import { capture, PAYMENTS } from "./scenes";

const { s1, s3, s4, s5, s6, s7, estimate } = capture;
const n = (value: number) => value.toLocaleString("en-US");

export function SameBytes() {
  return (
    <p>
      With and without headers, the value has the same fingerprint, {s1.with_headers.value_sha256.slice(0, 12)}. Programs that ignore headers both read {s1.without_headers.old_reader}.
    </p>
  );
}

export const Console = () => <Code>{s3.console.join("\n").replaceAll("\t", "  ")}</Code>;

/** The payment table as the loader creates it, without the file's comments. */
export function Columns() {
  const sql = capture.sql["001_schema.sql"];
  return <Code>{sql.slice(sql.indexOf("CREATE TABLE envelope.payment ("), sql.indexOf(");", sql.indexOf("CREATE TABLE envelope.payment (")) + 2)}</Code>;
}

export const PaymentRows = () => (
  <Rows caption="Payments kept by the loader" rows={PAYMENTS.map((p) => ({ event_id: p.id, cents: String(p.amount), producer: p.producer, offset: String(p.offset) }))} />
);

export function KeyedOrAppended() {
  const row = (after: string, run: typeof s3.first) => ({
    after,
    "one row per event_id": `${run.payment.length} rows, ${n(run.total_cents)} cents`,
    "append every delivery": `${run.appended.rows} rows, ${n(run.appended.total_cents)} cents`,
  });
  return <Rows caption="Money kept after redelivery" rows={[row("six deliveries", s3.first), row("all six again", s3.again as typeof s3.first)]} />;
}

export function Crashes() {
  const row = (crash: string, found: typeof s5.after_database_commit | typeof s5.before_database_commit) => ({
    "crash point": crash,
    "rows after crash": String(found.rows_after_crash.payment),
    "next read": String(found.read_again[1]),
    "rows after rerun": String(found.rows_after_rerun.payment),
  });
  return (
    <Rows
      caption="A crash on either side of the database commit"
      rows={[row("after commit", s5.after_database_commit), row("before commit", s5.before_database_commit)]}
    />
  );
}

export const SameRow = () => (
  <p>
    The two copies of e2 count as {s6.distinct_with_ingested_at} different rows with <code>ingested_at</code>, and {s6.distinct_without_ingested_at} without it.
  </p>
);

export const Repeated = () => (
  <Rows
    caption="Reading the producer header after a forwarder added it again"
    rows={[
      { "how it reads": "take the first", answer: s4.first },
      { "how it reads": "lastHeader", answer: s4.last },
      { "how it reads": "all values", answer: s4.values.join(", ") },
    ]}
  />
);

export const NoEventId = () => (
  <p>
    A seventh record with no <code>event_id</code> header was {s7.step[1]}, with the reason “{s7.step[2]}”, and the payment table stayed at {s7.payment_rows} rows.
  </p>
);

export const Estimate = () => (
  <p>
    Estimated, assuming 500 events a second, 200 bytes of payload, 150 bytes of headers and 3 copies of each: a day is {n(estimate.records_per_day)} records, {estimate.payload_gb} GB of payload plus {estimate.header_gb} GB of headers, and {estimate.with_copies_gb} GB with the copies. That is before compression, and without keys or record overhead. At ten times the rate it is {estimate.ten_times_with_copies_gb} GB a day.
  </p>
);

export function PracticeAnswer({ only }: { only: 1 | 2 | 3 | 4 }) {
  if (only === 1) return <p>3 rows (e7, e8 and e9), 125 cents. Offset 2 is e7 again, a duplicate, and the second reading is skipped by topic, partition and offset.</p>;
  if (only === 2) return <p>8 rows and 330 cents: the 165 cents of the four deliveries, twice over.</p>;
  if (only === 3) return <p>For e9, <code>lastHeader</code> gives new, and taking the first gives old.</p>;
  return <p>It finds no amount_cents at the top level. Whether that fails loudly or reads as empty depends on the reader, so ship the reader change first, or use headers.</p>;
}
