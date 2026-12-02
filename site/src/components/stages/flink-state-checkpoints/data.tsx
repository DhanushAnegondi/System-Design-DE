// The two choices, the estimates, the failures and the follow-ups. Wording is content/claims/c5.md.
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

export const Choices = () => (
  <Rows
    label="Three ways to write the output"
    head={["Choice", "What readers get", "Choose it when"]}
    rows={[
      ["Kafka transaction", "Committed output only, about a checkpoint later.", "The output is Kafka and readers can wait."],
      ["Keyed upsert, one writer", "Each write at once; during replay an older value can show until the job catches up.", "A database with a natural key, one fenced writer, and a replay that computes the same results and finishes."],
      ["At least once, repeats removed later", "Output at once, with repeats.", "Repeats are tolerable and cheap to remove downstream."],
    ]}
  />
);

export const Backends = () => (
  <Rows
    label="Two places for working state"
    head={["State backend", "Where state lives", "The trade"]}
    rows={[
      ["Heap (the default)", "Objects on the Java heap.", "Fast, and bounded by memory."],
      ["RocksDB", "Serialized, in a local database on the TaskManager's disk by default.", "More state fits; top throughput is lower. Named for incremental checkpoints."],
    ]}
  />
);

export function Sizes() {
  const s = sizing();
  return (
    <>
      <p>
        <strong>Estimate of a crash.</strong> Assume 2,000 events a second, a checkpoint every 60 seconds that takes 10, a crash just before one completes, the job down for 120 seconds, and 5,000 events a second of capacity.
      </p>
      <ul>
        <li>Up to <code>2,000 x 70</code> = {n(s.redone)} events are redone.</li>
        <li><code>2,000 x 120</code> = {n(s.arrived)} more arrive while it is down.</li>
        <li>That is {n(s.backlog)} to catch up, at <code>5,000 - 2,000</code> = 3,000 a second: about {s.seconds} seconds.</li>
        <li>With a transactional sink, a record can wait about {s.visible} seconds to be visible in normal running.</li>
      </ul>
      <p>
        <strong>Estimate of state.</strong> Assume 5 million riders and 100 bytes each: {s.megabytes} MB. Writing all of it every 60 seconds is about {s.rate} MB a second. At ten times the riders it is {s.tenGigabytes} GB and {s.tenRate} MB a second, and heap state with full checkpoints is the first thing we would re-check.
      </p>
    </>
  );
}

const BROKEN = [
  [
    "Checkpoints time out under backpressure and the job restarts in a loop",
    "The failed checkpoint count climbs, alignment takes long, and no new checkpoint completes. Backpressure means a slow step makes the steps before it wait.",
    "Find the slow step and add capacity. Use unaligned checkpoints if writing state is not the limit. Allow some failures only with an alert.",
  ],
  [
    "A transaction expires during a long outage",
    "A count of output against input per station shows a missing range.",
    "Raising a timeout does not recover it. While the input is still retained, find the missing range, rebuild it into an isolated output and check it before switching readers, or use a destination with an explicit replay rule. Stop or fence the old writer before a shared-target cutover. Then lengthen the timeout, and the broker ceiling if it is lower.",
  ],
  [
    "Readers were left on read_uncommitted",
    "Duplicates appear after a restart.",
    "Set read_committed, and remove the repeats already read by their key.",
  ],
  [
    "Readers see nothing for a long time",
    "The consumer's position stops at an open transaction.",
    "Check the job and its checkpoints. A shorter interval makes commits more frequent.",
  ],
  [
    "A new release will not restore",
    "The restore fails with an error naming state that matches no operator.",
    "Restore the old job from the savepoint and set uids. Skipping state with --allowNonRestoredState loses it, so decide that on purpose.",
  ],
  [
    "The source kept less history than the outage or rewind needs",
    "The earliest offset kept is past the checkpoint's offset, and the counts have a gap.",
    "Rebuild the gap from another copy. Then set retention well beyond the worst outage.",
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
  ["Is Flink exactly once?", "For its own state, yes, with checkpoints in exactly-once mode. End to end depends on the source and the sink.", "Yes."],
  ["Checkpoint or savepoint for an upgrade?", "A savepoint, with stable uids and a tested restore.", "They are the same."],
  ["Why do downstream readers lag by a minute?", "The transaction commits with the checkpoints.", "Kafka is slow."],
  ["Checkpoints take 10 minutes. What do you do?", "Ask whether alignment or writing takes the time, then look at backpressure, state size, incremental checkpoints and unaligned ones, in that order.", "Increase the timeout."],
  ["Can you double the parallelism?", "Restore from a savepoint with the new number, up to the max parallelism.", "Change it and restart without state."],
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
