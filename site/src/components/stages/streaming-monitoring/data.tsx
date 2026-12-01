// The question table, the lag choices, the readings, the estimates, the failures and the follow-ups.
// Wording is content/claims/d7.md.
import type { ReactNode } from "react";
import { Reveal } from "@/components/page/reveal";
import { ageOfOldestUnread, backlog, drainSeconds, stateBytes, writeSeconds } from "./rules";

const n = (value: number) => value.toLocaleString("en-US");
// A short sum stays on one line at 390 px; a break inside "2,500 - 2,000" reads as two numbers.
const oneLine = (sum: string) => <span className="whitespace-nowrap">{sum}</span>;

function Rows({ label, head, rows }: { label: string; head: readonly string[]; rows: readonly (readonly ReactNode[])[] }) {
  return (
    // On a phone the first column would otherwise split a word across lines; cells hold words, not long metric names.
    <table aria-label={label} className="mt-4 w-full text-left [&_tr>*:first-child]:[overflow-wrap:normal] [&_tr>*:first-child]:[word-break:normal]">
      <thead>
        <tr>
          {head.map((title) => (
            <th key={title} className="pr-3 text-left">{title}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((cells) => (
          <tr key={String(cells[0])}>
            {cells.map((cell, i) => (
              <td key={head[i]} className="py-1 pr-3 align-top">{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export const Questions = () => (
  <Rows
    label="Four questions and the number for each"
    head={["Question", "Number to read"]}
    rows={[
      ["Is input waiting?", "Lag: records not yet read, from the source or the group tool"],
      ["How late is event time?", "Watermark lag and the time from event to source"],
      ["How much is remembered?", "The full size of the last checkpoint"],
      ["Can the job recover?", "Completed and failed checkpoints, their duration and restarts"],
    ]}
  />
);

export const Choices = () => (
  <Rows
    label="Three places to measure lag"
    head={["Measure", "What it reads, and when to choose it"]}
    rows={[
      ["Group tool", "The committed position against the end of the log. Choose it for one check across all groups; on Flink it moves in steps."],
      ["Consumer metric", <><code>records-lag-max</code>, from the current offset. Choose it to avoid waiting for a checkpoint; it goes missing when the consumer stops.</>],
      ["Source metric", <><code>pendingRecords</code>, the records the Flink source has not fetched yet. Choose it with the Flink Kafka source; another source may not report it.</>],
    ]}
  />
);

export const Together = () => (
  <>
    <p>When records wait or time is late:</p>
    <Rows
      label="Readings when records wait or time is late"
      head={["What you see", "First suspect, then next look"]}
      rows={[
        ["pendingRecords rising, a task busy near 1,000 ms/s", "That task is the limit. Check busy time per subtask: one subtask only means skew."],
        ["Source back pressured, sink busy", "A slow sink. Check the sink's store."],
        ["Watermark lag high, nothing pending, idle time rising", "No events arriving. Ask whether the producer is expected to be silent."],
        ["Watermark lag high, one partition silent", "An idle partition holding the minimum. Check the watermark per operator and the idleness setting."],
      ]}
    />
    <p className="mt-4">When the job looks fine:</p>
    <Rows
      label="Readings when the job looks fine"
      head={["What you see", "First suspect, then next look"]}
      rows={[
        ["Committed lag climbing, records processed rising", "Checkpoints not completing. Check the completed and failed counts, and commitsFailed."],
        ["Full size rising day after day at steady traffic", "State never cleared. Check state expiry and window settings."],
        ["No samples at all", "Job or reporter down. Check job status, and alert on absence."],
      ]}
    />
  </>
);

export function Sizes() {
  const stop = backlog(2000, 600);
  const drain = drainSeconds(stop, 2500, 2000);
  const held = stateBytes(1_000_000, 200);
  const write = writeSeconds(held, 50);
  const tenfold = writeSeconds(stateBytes(10_000_000, 200), 50);
  return (
    <>
      <p>
        <strong>Estimate.</strong> Assume 2,000 records a second in, a capacity of 2,500 a second and a 10-minute stop, with constant rates.
      </p>
      <Rows
        label="Catching up after a 10-minute stop"
        head={["Catch-up", "Working", "Result"]}
        rows={[
          ["Backlog after the stop", oneLine("2,000 x 600"), <>{oneLine(n(stop))} records</>],
          ["Drain rate", oneLine("2,500 - 2,000"), "500 a second"],
          ["Time to drain", oneLine(`${n(stop)} / 500`), `${n(drain)} s, ${drain / 60} minutes`],
          ["Capacity of 2,000 or less", "no spare capacity", "never drains"],
        ]}
      />
      <p className="mt-4">
        With the delete retention policy, <code>retention.ms</code> limits how long a log is kept, so it sets how soon a lagging job must read. Estimated, assuming a steady input, the oldest unread record is {n(ageOfOldestUnread(stop, 2000))} s old when the job restarts, and it gets younger as the job catches up. Retention must outlast the longest stop you want to survive. The first limit you meet is capacity at or below the input rate, where the backlog never drains.
      </p>
      <Reveal label="Show the state estimate">
        <p>
          <strong>Estimate.</strong> Assume 1,000,000 keys at 200 bytes each and a store that writes 50 MB a second.
        </p>
        <Rows
          label="Writing the whole state"
          head={["State", "Working", "Result"]}
          rows={[
            ["Values held", "1,000,000 x 200 bytes", `${held / 1e6} MB`],
            ["Writing them all", `${held / 1e6} MB / 50 MB a second`, `${write} s`],
            ["Ten times the keys", "2,000 MB / 50 MB a second", `${tenfold} s`],
          ]}
        />
        <p className="mt-4">
          Actual state has overhead that this does not estimate, and with incremental checkpoints the size persisted can differ from the full size.
        </p>
      </Reveal>
    </>
  );
}

const BROKEN = [
  [
    "Job or consumer down, and the lag line is gone",
    "A graph with no line is not zero lag. An alarm on missing data fires. Amazon CloudWatch treats missing data as missing by default, and you can choose to treat it as breaching.",
    "Restart it, then compare the age of the backlog with the topic's retention.",
  ],
  [
    "Backlog older than retention",
    "While the job is down nothing reports the age of the oldest unread record. Estimated, assuming a steady input: backlog divided by input rate, 1,200,000 / 2,000 = 600 s. Compare that with retention.ms.",
    "Add capacity or lengthen retention before the oldest records expire. After they expire, backfill from another copy.",
  ],
  [
    "An idle partition freezes the windows",
    "Watermark lag keeps growing while lag is low and one partition is silent.",
    "Confirm the partition is really silent, then add an idle timeout to the watermark strategy. The Kafka source does not go idle by itself when parallelism is higher than the partition count.",
  ],
  [
    "Checkpoints stop completing",
    "Time since the completed count last rose keeps growing. A checkpoint that hangs is discarded after 10 minutes by default, which counts as a failure.",
    "Find the slow or back pressured operator and fix that cause. Then watch the completed count rise.",
  ],
  [
    "A restart loop looks like running",
    "The restart count rises while the completed count stays flat.",
    "Read the first failure and fix it. Then watch both counts.",
  ],
  [
    "State grows without bound",
    "The full size trend climbs day after day at steady traffic.",
    "Add expiry or windows. State already held does not shrink by watching it.",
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
  ["Lag is zero. Is the data fresh?", "Nothing waiting is not results emitted. Check the watermark and the time of the latest output.", "Yes."],
  ["Group lag climbs and drops in steps on your Flink job. Bug?", "No. The source commits offsets when checkpoints complete, so the group position moves in steps. If it only rises, check that checkpoints complete.", "The consumer is unstable."],
  ["The source is back pressured. Scale the source?", "Look downstream. The slow part is after the last back pressured task, and the pressure spreads upstream.", "Add source parallelism."],
  ["No failed checkpoints. Healthy?", "One may be hanging. Check when one last completed.", "Yes."],
  ["Which alerts page you at night?", "No samples at all, time since the last completed checkpoint, the delay a user feels, and a backlog near retention.", "Every metric over a threshold."],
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
