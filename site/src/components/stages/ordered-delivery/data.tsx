// The captured rows and the labelled simulations the lesson names (scripts/capture_patterns.py p16).
import { Code, Rows } from "@/components/page/data-blocks";
import { capture, name, names, type Event } from "./scenes";
import { Simulated } from "@/components/proto/readouts/simulated";

const { order, packing, resend, hole, new_topic, simulation, practice, estimate } = capture;
const fmt = (n: number) => n.toLocaleString("en-US");
const PARTITIONS = ["0", "1", "2"] as const;

export const Partitions = () => (
  <Rows
    caption={`Where the ${order.records.length} events landed, in offset order`}
    rows={PARTITIONS.map((partition) => ({
      partition,
      events: (order.records as unknown as [number, number, string, number][]).filter((r) => String(r[0]) === partition).map((r) => `${r[2]}#${r[3]}`).join(", "),
    }))}
  />
);

export const Batches = () => (
  <Rows
    caption="Records in each record batch of each partition's log"
    rows={([["batch.num.messages=1", packing.one_per_batch.batches], ["linger.ms=1000", packing.long_linger.batches]] as const).map(([setting, batches]) => ({
      setting,
      ...Object.fromEntries(PARTITIONS.map((p) => [`partition ${p}`, batches[p].join(", ")])),
    }))}
  />
);

export const RetrySwap = () => {
  const { batches, log, last_wins } = simulation.retry_swap;
  return (
    <>
      <Simulated />
      <Rows
        caption="Retry with idempotence off"
        rows={batches.map((batch, i) => ({ batch: String(i + 1), events: names(batch), "first try": i ? "succeeds" : "fails, then retried" }))}
      />
      <p>The log order becomes {names(log)}, and a table that keeps the last arrival says {last_wins[1]}.</p>
    </>
  );
};

export const Hole = () => (
  <Rows
    caption="One record too large, one record per batch"
    rows={hole.deliveries.map((d) => ({ event: `b1#${d.seq}`, "delivery report": d.error ?? "stored", offset: d.offset === null ? "none" : String(d.offset) }))}
  />
);

export function NewTopic() {
  const row = (producer: string, waited: boolean) => {
    const topics = new_topic.filter((t) => t.waited_for_leader === waited);
    return {
      producer,
      topics: String(topics.length),
      "topics with loss": String(topics.filter((t) => t.lost.length).length),
      "records with no offset": String(topics.reduce((sum, t) => sum + t.reported_without_offset.length, 0)),
    };
  };
  return (
    <>
      <p>In this run (one broker; the counts vary between runs), the producer reported some first records as delivered that were not in the log.</p>
      <Rows caption={`${new_topic.length} new topics in one run, ${order.records.length} events each`} rows={[row("sent at once", false), row("waited for each leader first", true)]} />
    </>
  );
}

const step = (marker: string) => capture.sql["steps.sql"].split(`-- step: ${marker}\n`)[1].split("-- step:")[0].trim();

export const ReceiverStatement = () => (
  <>
    <Code>{step("apply_if_newer")}</Code>
    <p>In the run the sequence check also held {resend.held.length} event for a person: the conflicting b1#{resend.held[0][3]}.</p>
  </>
);

export const Resend = () => {
  const ended = (rows: unknown, bike: string) => (rows as Event[]).filter((r) => r[0] === bike).map((r) => `${r[1]}, ${r[2]}`).join("");
  return (
    <>
      <Rows
        caption="Sent again after the 9, all appended to b1's partition"
        rows={(resend.steps.slice(order.records.length) as unknown as [number, number, string, number, string, string][]).map((s) => ({
          offset: String(s[1]),
          event: `${s[2]}#${s[3]} ${s[4]}`,
          "receiver says": s[5],
        }))}
      />
      <Rows
        caption="Where each bike ended"
        rows={["b1", "b2", "b3"].map((bike) => ({ bike, "last arrival wins": ended(resend.last_wins, bike), "sequence check": ended(resend.checked, bike) }))}
      />
    </>
  );
};

export const Estimate = () => (
  <p>
    Estimated for our order-free bulk API, which takes at most one event of a key in each request, assuming 20 ms for each request, one request in flight and 500 records a request: {estimate.requests_per_second} requests a second. One key then advances at most {estimate.requests_per_second} events a second, and all keys together at most {fmt(estimate.records_per_second)} records a second when at least 500 keys are waiting. A key that produces an assumed 200 events a second falls behind by {estimate.hot_key_backlog_per_second} events each second.
  </p>
);

export const PracticeRows = () => (
  <>
    {([["The outbox, oldest first", 0], ["The outbox, continued", 3]] as const).map(([caption, from]) => (
      <Rows key={from} caption={caption} rows={(simulation.outbox as Event[]).slice(from, from + 3).map((e) => ({ event: name(e), status: e[2] }))} />
    ))}
  </>
);

export function NaiveArrival() {
  const b1 = (simulation.naive.stored as Event[]).filter((e) => e[0] === "b1");
  return <p>b1 arrives {b1.map((e) => e[1]).join(", ")}. A table that keeps the last arrival says {b1[b1.length - 1][2]}, although the bike is in repair.</p>;
}

export function Requests() {
  const clean = simulation.one_per_key_without_failure;
  const naive = simulation.naive.requests.length;
  return (
    <>
      <Simulated />
      <Rows caption="One event per bike in each request" rows={(simulation.one_per_key.requests as unknown[]).map((request, i) => ({ request: String(i + 1), events: names(request) }))} />
      <p>
        That is {simulation.one_per_key.requests.length} requests against {naive} for the naive sender, which already includes its retry. With no failure it is {clean.length} requests: {clean.map((request) => `[${names(request)}]`).join("; ")}.
      </p>
    </>
  );
}

export function Checked() {
  const [, seq, status] = practice.checked_on_naive_arrival.row[0];
  return (
    <>
      <Rows caption="The same arrivals through the sequence check" rows={(practice.checked_on_naive_arrival.steps as [number, string][]).map(([event, outcome]) => ({ "b1 event": String(event), outcome }))} />
      <p>b1 ends at {seq}, {status}.</p>
    </>
  );
}

export const NextOnly = () => (
  <Rows
    caption="Applying only the next number"
    rows={practice.next_only_on_naive_arrival.map((s) => ({ arrived: String(s.arrived), "applied now": s.applied.join(", ") || "none", held: s.held.join(", ") || "none" }))}
  />
);
