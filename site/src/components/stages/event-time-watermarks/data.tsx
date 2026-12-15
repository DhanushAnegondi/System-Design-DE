// The Spark batches, the choice, the sizing, the failures and the follow-ups. Wording is content/claims/c4.md.
import { Reveal } from "@/components/page/reveal";
import { sizing } from "./rules";

const n = (value: number) => value.toLocaleString("en-US");

function Rows({ label, head, rows }: { label: string; head: readonly string[]; rows: readonly (readonly string[])[] }) {
  return (
    <table aria-label={label} className="mt-4 w-full text-left">
      <thead>
        <tr>
          {head.map((title) => (
            <th key={title} className="pr-3 text-left">{title}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((cells) => (
          <tr key={cells[0]}>
            {cells.map((cell, i) => (
              <td key={head[i]} className="py-1 pr-3 align-top">{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Clock values only: which batch rejects e6 depends on the version, mode and plan.
export const SparkBatches = () => (
  <Rows
    label="Four assumed Spark micro-batches"
    head={["Batch", "Events", "Watermark it starts with"]}
    rows={[
      ["A", "e1 e2 e3", "none yet"],
      ["B", "e4 e5", "08:04"],
      ["C", "e6", "08:06"],
      ["D", "e7", "08:06"],
    ]}
  />
);

export const Choices = () => (
  <Rows
    label="Three ways to handle late events"
    head={["Choice", "What you get", "Choose it when"]}
    rows={[
      ["Long bound, no allowed lateness", "A later first answer, with more time for out-of-order events.", "One on-time answer is enough, and a rare late loss is acceptable or repaired separately."],
      ["Short bound, allowed lateness", "An early answer, then updated counts.", "The sink can replace an earlier count."],
      ["Short bound, batch repair (ours)", "An early answer, repaired later in a separate table from raw events.", "Someone needs a checked number later."],
    ]}
  />
);

export function Sizes() {
  const { held, counts, rows, megabytes } = sizing();
  return (
    <>
      <p>
        <strong>Estimate.</strong> Assume a steady 200 events a second, 1,000 stations, 5 minute windows, a watermark about 2 minutes behind the newest event time, and 5 minutes of allowed lateness.
      </p>
      <p>
        A window is held for about <code>5 + 2 + 5</code> = {held} minutes of event time. Budget for about three windows per station at once: {n(counts)} running counts.
      </p>
      <p>
        If the job keeps every event instead, budget <code>200 x {held * 60}</code> = {n(rows)} rows. At an assumed 200 bytes each, that is {megabytes} MB before engine overhead, and {n(megabytes * 10)} MB at ten times the traffic.
      </p>
      <p>A stalled watermark or a burst can raise this. The first limit to watch is memory when events are kept instead of counted.</p>
    </>
  );
}

const BROKEN = [
  [
    "One partition goes silent",
    "currentInputWatermark stops moving, and window rows stop although other docks report.",
    "Mark it idle with withIdleness only when the others may go on without its data and the late-data path can repair the missed counts. A stalled feed with a gap needs recovery and reconciliation.",
  ],
  [
    "A dock clock jumps to tomorrow",
    "The watermark is far ahead of the wall clock, and late drops jump.",
    "Refuse such times at the ingest API, before any watermark sees them. If one got in, correct it or set it aside in the repair job's input, then rebuild the affected windows. A live job whose watermark jumped stays stuck until real time passes that date. To free it sooner, restart it without its saved state (in Spark, with a new checkpoint), reading from before the affected windows, with that record filtered out ahead of the watermark rule.",
  ],
  [
    "One input races ahead while catching up after an outage",
    "State and checkpoint size grow, and the slow input's watermark lags.",
    "withWatermarkAlignment pauses the fast input (FLIP-27 sources only, Flink's newer source interface). Or give the slow one more capacity.",
  ],
  [
    "More events are lost as late than expected",
    "numLateRecordsDropped or the side output grows, or live and final counts differ more often. Not every event beyond the bound is discarded.",
    "Measure the delay (arrival time minus event time), then widen the bound or the allowed lateness.",
  ],
  [
    "A Spark query keeps its state forever",
    "State rows grow and do not fall. It runs in complete mode, or the watermark is on a different column.",
    "Use append or update mode, with the watermark on the aggregation's column and set before the aggregation. A changed query may need a new checkpoint.",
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
  ["What bound would you pick?", "Take it from the measured delay of events and from how late the answer may be, then say what happens to the rest.", "Five seconds is standard."],
  ["An event is behind the watermark. Is it dropped?", "For a window, only if the watermark is past that window's end plus the allowed lateness.", "Yes, always."],
  ["Is it the same in Spark?", "No. The watermark moves between micro-batches, and data past the delay may or may not count, so there is no firm cut-off to test against.", "Identical."],
  ["Results stopped and there are no errors. What now?", "Check the watermark, then look for a silent partition.", "Restart the job."],
  ["How do you make the number right in the end?", "Keep the raw events, recompute them in batch, and write a separate table.", "Set allowed lateness to a week, with no word on what that costs."],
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
