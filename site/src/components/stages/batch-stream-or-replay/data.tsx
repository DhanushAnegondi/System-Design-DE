// The choice table, what the log still holds, the estimate, the failures and the follow-ups.
// Wording is content/claims/f1.md.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { KEPT_DAYS, PER_DAY, PROCESSED_A_SECOND, REBUILD_DAYS, REPLAY_SECONDS } from "./scenes";
import { daysLeft, eventsIn, gigabytes, hours, netRate } from "./rules";

export const Choices = () => (
  <Rows
    caption="Three ways to build the dashboard's totals"
    rows={[
      { Choice: "Lambda", "Right when": "The exact answer needs logic the stream path cannot run, or history the log no longer holds", "What to check or pay": "One rule written twice, and a boundary day at serving" },
      { Choice: "Kappa", "Right when": "One stream program gives the exact answer and the history is kept in a replayable form", "What to check or pay": "Retention, replay time, and a version with its own output" },
      { Choice: "One program, files and stream", "Right when": "History is in files and the engine promises the same final results in both modes", "What to check or pay": "The boundary between the file run and the stream run" },
    ]}
  />
);

export const Limits = () => (
  <Rows
    caption="What the log still holds"
    rows={[
      {
        Limit: "Time",
        Setting: "log.retention.hours 168 (7 days), or retention.ms per topic",
        "What it means for a replay": "Old segments are discarded, and raising it later does not bring them back. We compare the oldest kept offset's time with the first day's midnight.",
      },
      {
        Limit: "Size",
        Setting: "retention.bytes: no size limit by default, counted per partition",
        "What it means for a replay": "Data can go by size before time, so multiply the limit by the partition count.",
      },
      {
        Limit: "Compaction",
        Setting: "Keeps at least the last value per key in a partition",
        "What it means for a replay": "Current state per key can be rebuilt, a total over every change cannot: revenue per ride day from each ride's latest fare, yes, the count of fare corrections, no.",
      },
      {
        Limit: "Tiered storage",
        Setting: "remote.storage.enable is false by default, and compacted topics are not supported",
        "What it means for a replay": "Remote segments are also deleted once past retention.ms: cheaper to keep, not longer. For older days we keep raw files outside Kafka, another source with its own order and format.",
      },
    ]}
  />
);

const count = (n: number) => n.toLocaleString("en-US");
const size = (gb: number) => `${gb} GB`;
const backlog = eventsIn(REBUILD_DAYS, PER_DAY);
const kept = eventsIn(KEPT_DAYS, PER_DAY);
const arriving = Math.round(PER_DAY / 86_400);
const rounded = Math.round(REPLAY_SECONDS / 50) * 50;

export const Sizes = () => (
  <>
    <p>
      <strong>Estimated, assuming</strong> {count(PER_DAY)} events a day, 500 bytes each, 3 copies and no compression.
    </p>
    <Rows
      caption="Data a replay reads and data the topic keeps"
      rows={[
        { Window: `${REBUILD_DAYS} days to rebuild`, Events: count(backlog), "Size once": size(gigabytes(backlog, 500, 1)), "With 3 copies": size(gigabytes(backlog, 500, 3)) },
        { Window: `${KEPT_DAYS} days the topic keeps`, Events: count(kept), "Size once": size(gigabytes(kept, 500, 1)), "With 3 copies": size(gigabytes(kept, 500, 3)) },
      ]}
    />
    <p className="mt-4">
      For the time, assume job v2 processes {count(PROCESSED_A_SECOND)} events a second while new ones arrive at {count(PER_DAY)} / 86,400 = {arriving} a second. It gains {count(netRate(PROCESSED_A_SECOND, PER_DAY))} a second, so {count(backlog)} events take about {count(rounded)} seconds, {hours(REPLAY_SECONDS).toFixed(1)} hours.
    </p>
    <p className="mt-4">
      The oldest record needed, from the first affected day&apos;s midnight, is a little over {REBUILD_DAYS} days old when the replay starts. With {KEPT_DAYS} days kept, retention deletes it between {daysLeft(KEPT_DAYS, REBUILD_DAYS + 1)} and {daysLeft(KEPT_DAYS, REBUILD_DAYS)} days after the start, well after {hours(REPLAY_SECONDS).toFixed(1)} hours. With exactly {REBUILD_DAYS} days kept, it could be deleted while the replay reads it. Raising retention afterwards does not bring back segments already discarded.
    </p>
    <p className="mt-4">
      This is an estimate, and it changes with your own rates.
    </p>
  </>
);

const BROKEN = [
  [
    "The days needed are already deleted",
    "The earliest offset's time is later than the first day's midnight.",
    "Job v2 first builds the whole days the log no longer fully holds from the raw files, in a bounded run over a fixed set of files. It then starts on the log at the first day the log fully holds and skips records of earlier days, so no day is built from both. Mark those days until they are compared.",
  ],
  [
    "Job v2 starts at the end of the log",
    "Its table holds today only, and its lag is near zero at once.",
    "Stop v2 and empty revenue_v2. Start it on a new consumer group or checkpoint with explicit start offsets: one that already holds offsets resumes from them and ignores the start setting. The per-day comparison catches a missed step.",
  ],
  [
    "A day is counted in both batch and speed",
    "The day's total is about double at the boundary.",
    "Use one boundary rule: batch owns the days up to the boundary day and speed only the days after it.",
  ],
  [
    "The two code paths drift apart",
    "Per-day totals differ after the batch run lands.",
    "Keep one shared definition of the rule, and test both paths on the same input.",
  ],
  [
    "The replay sends emails again",
    "Customers report repeats.",
    "Keep effects out of the rebuilt job, and remove duplicates in the consumer that sends them.",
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
    "Why not Kappa everywhere?",
    "Retention, compaction, state and side effects can each stop a replay, and batch wins when the exact answer needs a file or an operation the stream engine cannot run.",
    "Lambda is old.",
  ],
  [
    "How do you fix a month of wrong numbers?",
    "Start a new version beside the old one, compare it per day, switch the view, and keep the old one for a rollback.",
    "Reset the offsets on the live job.",
  ],
  [
    "Is the replayed number the same?",
    "Only for what is deterministic over the same input. Records the live run dropped as late can be counted by the replay, so a day can differ for reasons other than the fix.",
    "Same code, same result.",
  ],
  [
    "How long will it take?",
    "Events divided by the net rate, the job's speed less the arrivals, and compared with the time the oldest needed record has left.",
    "Events divided by throughput.",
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
