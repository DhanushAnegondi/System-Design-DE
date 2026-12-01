// The sink choices, the sizing, the failures and the follow-ups. Wording is content/claims/c3.md.
import { Reveal } from "@/components/page/reveal";
import { batches, perTrigger } from "./rules";

const n = (value: number) => value.toLocaleString("en-US");

const SINKS = [
  ["foreachBatch into PostgreSQL, keyed (ours)", "The rows live in a database and each has a stable id."],
  ["foreachBatch into Delta Lake with transaction ids", "The output is a Delta table: the table ignores a write it has seen."],
  ["Kafka sink, repeats removed by the reader", "The output is another topic. Give every row a unique key."],
] as const;

export const SinkChoices = () => (
  <table aria-label="Which sink to choose" className="mt-4 w-full text-left">
    <thead>
      <tr>
        <th className="w-1/2 pr-3 text-left">Sink</th>
        <th className="text-left">Choose it when</th>
      </tr>
    </thead>
    <tbody>
      {SINKS.map(([sink, when]) => (
        <tr key={sink}>
          <td className="py-1 pr-3 align-top">{sink}</td>
          <td className="py-1 align-top">{when}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

export function Sizes() {
  const [peak, average, stopped, limit, interval] = [2000, 500, 7200, 300_000, 60];
  const backlog = perTrigger(average, stopped);
  const arriving = perTrigger(average, interval);
  const falls = limit - arriving;
  return (
    <>
      <p>
        <strong>Keeping up.</strong> Assuming a peak of {n(peak)} events a second and a 1 minute trigger, the query must sustain at least{" "}
        <code>{n(peak)} x {interval} = {n(perTrigger(peak, interval))}</code> events a minute. The per-trigger limit and the measured processing rate must both reach it: a batch that finishes quickly under too low a limit still falls behind.
      </p>
      <p>
        <strong>The limit.</strong> <code>maxOffsetsPerTrigger</code> caps the offsets in one batch. The default is no limit, so after a stop one batch can be very large.
      </p>
      <p>
        <strong>Catching up.</strong> Assuming a 2 hour stop at an average {average} events a second, <code>{average} x {n(stopped)} = {n(backlog)}</code> events wait. With a limit of {n(limit)} and an assumed {interval} second batch, {n(arriving)} new events arrive meanwhile, so the backlog falls by {n(falls)} a batch:{" "}
        <code>{n(backlog)} / {n(falls)}</code> is {(backlog / falls).toFixed(1)}, so {batches(backlog, limit, arriving)} batches.
      </p>
      <p>
        That is about {batches(backlog, limit, arriving)} minutes only if every batch, the smaller last one included, and its scheduling take a minute. Measure how long batches take, and keep the catch-up time far inside the topic&apos;s retention (how long it keeps events).
      </p>
    </>
  );
}

const BROKEN = [
  [
    "The checkpoint is deleted or moved",
    "A gap in the rows, or a flood of repeats.",
    "Start a new query on a new checkpoint, with startingOffsets set before its first start to earliest, or to a chosen offset the topic still holds. The keyed sink absorbs the repeats. For events the topic no longer holds, see Wanted offsets have expired.",
  ],
  [
    "Wanted offsets have expired",
    "The query fails, because failOnDataLoss is true.",
    "Repair is possible only if the ride API keeps every event, with its event_id, for longer than the longest outage plus the time to notice and repair. Start a new checkpoint with startingOffsets set to earliest, which reads what the topic still holds and what arrives next. A person then reloads from the API, through the same keyed insert, everything from the last event stored before the failure to the first one stored after the restart in both partitions, with an overlap at both ends. Check that each of those ids is in ride_events or rejects. If the API holds only current ride state, or its history has expired too, record the gap as unrecoverable: a new checkpoint does not bring expired events back.",
  ],
  [
    "Batches are slower than events arrive",
    "The distance behind the topic keeps growing.",
    "Add capacity. If oversized batches are the cause, lower the per-trigger limit, keeping it above the arrival rate. Measure again.",
  ],
  [
    "The database is down",
    "The function raises an error and the query stops.",
    "Bring the database back and restart the query. The batch runs again.",
  ],
  [
    "A bad release sends unreadable events",
    "The query stops on a batch where every row is bad.",
    "Those events are still waiting, so fixing only the sender is not enough. Fix how our function reads them, then restart. If they cannot be read at all, a person must decide how to set them aside, because rejecting every row still stops the batch.",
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
  ["Is it exactly once?", "It needs a source that can be read again and a sink that ignores repeats. Then name your sink and how it does that.", "Spark guarantees it."],
  [
    "Why not skip batch ids you have already seen, in your database?",
    "It works if the batch id is stored in the same transaction as the rows. It fails after a new checkpoint restarts the numbering, and does not stop a second copy from the producer.",
    "Batch ids are unique.",
  ],
  ["You changed the shuffle partition count and the query did not take it. Why?", "That setting cannot change once the query has run: it needs a new checkpoint.", "Restart it again."],
  ["Where is your consumer lag?", "This source commits no offsets to Kafka, so read progress from the query itself and compare it with the topic.", "In Kafka's consumer group tool."],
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
