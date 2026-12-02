// The tables of the question; the sizing figures are computed in rules.ts.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { BYTES, CAPACITY, OUTAGE_HOURS, PER_SECOND, RETENTION_HOURS, SIZES } from "./rules";

const n = (value: number) => value.toLocaleString("en-US");

// The unit sits in the label, so no value breaks over two lines on a phone. Decimal units: 1 GB is 10^9 bytes.
export const Load = () => (
  <Rows
    stack={false}
    caption={`Estimated: ${n(PER_SECOND)} events a second of ${n(BYTES)} bytes, ${OUTAGE_HOURS} hours down, ${n(CAPACITY)} a second capacity`}
    rows={[
      { quantity: `Records in ${RETENTION_HOURS} hours, millions`, value: `${SIZES.records / 1e6}` },
      { quantity: "Their size in GB, uncompressed", value: `${SIZES.bytes / 1e9}` },
      { quantity: "Backlog after the outage, millions", value: `${SIZES.backlog / 1e6}` },
      { quantity: "Time to catch up", value: `${SIZES.catchUpSeconds / 3600} hours` },
    ]}
  />
);
export const Boundaries = () => (
  <Rows
    caption="Each boundary: what is promised, and what covers the gap"
    rows={[
      { boundary: "Service to database", promise: "order and outbox event commit together", gap: "publishing happens later, and the relay may send twice" },
      { boundary: "Relay to Kafka", promise: "the producer's own retries add no copy, within a session", gap: "a relay that sends again; the merge ignores the repeat" },
      { boundary: "Kafka to raw table", promise: "ordered, exactly once within a channel", gap: "lost token, rejected rows; keep ids and offsets" },
      { boundary: "Raw to orders", promise: "stream position moves only on commit", gap: "copies and old versions; the version rule" },
      { boundary: "Orders to report", promise: "totals and status read in one query", gap: "late input; the day reopens" },
    ]}
  />
);

export const Choice = () => (
  <Rows
    caption="Three ways from Kafka to Snowflake"
    rows={[
      { way: "Snowflake connector", "pick it when": "minutes or seconds matter; least own code", "you still own": "rejected rows and the merge" },
      { way: "Files, then Snowpipe or COPY", "pick it when": "minutes to hours is fine and files are wanted", "you still own": "file names, load history, the merge" },
      { way: "Your own consumer", "pick it when": "you need custom logic", "you still own": "the offset stored with the output, and the merge" },
    ]}
  />
);

export const Tables = () => (
  <Rows
    caption="The tables of one order"
    rows={[
      { table: "raw_orders", "one row is": "a delivered record: event_id, order_id, version, status, amount, order_day, topic, partition, offset" },
      { table: "orders", "one row is": "one order at its newest version. Key: order_id, kept by the merge" },
      { table: "applied_events, conflicts", "one row is": "a handled id with its disposition, or two different contents for one id or version" },
      { table: "manifests", "one row is": "an hour's published event ids and the order days they affect. Key: hour, version" },
      { table: "day_status", "one row is": "a day: state, input version, input boundary, checked at. Key: order_day" },
    ]}
  />
);

const BROKEN = [
  ["A bad record stops the task", "task failed, lag grows", "fix or set the record aside, restart, then check by id the few rows loaded after it"],
  ["Rows are rejected while offsets move on", "channel error counts, error table, ids not applied", "reload with the same event id and version; the day stays provisional"],
  ["A channel is dropped or ages out", "the same partition and offset twice in raw", "the version rule keeps orders right; clean raw by partition and offset if needed"],
  ["The connector is down past retention", "earliest offset is above the last committed; ids missing", "publish again from the outbox; the day stays provisional"],
  ["Several source rows for one order", "the merge task fails", "set conflicting versions aside, keep one row per order, rerun; the stream did not move"],
] as const;

// One reveal per failure: as a table it ran to 815 px on a phone.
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
