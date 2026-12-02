// The sink choice, the estimates, the failures and the follow-ups. Wording is content/claims/c7.md.
import { Reveal } from "@/components/page/reveal";
import { day, minimumFiles, perCommit, snapshotsKept } from "./rules";

const n = (value: number) => value.toLocaleString("en-US");

function Rows({ label, head, rows }: { label: string; head: readonly string[]; rows: readonly (readonly string[])[] }) {
  return (
    // On a phone the first column would otherwise split a word across lines.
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
    label="Three ways to write the stream"
    head={["Writer", "Commits", "Choose it when"]}
    rows={[
      ["Flink sink", "After a successful checkpoint.", "You already process streams with state or event time."],
      ["Spark job", "Each batch written, on your trigger.", "Your team runs Spark and minute-level triggers are enough."],
      ["Connect sink", "Every 5 minutes by default.", "You copy topics into tables with little or no processing."],
    ]}
  />
);

export function Sizes() {
  const one = day(2000, 100, 4, 1);
  const five = day(2000, 100, 4, 5);
  const whole = minimumFiles(2000, 100);
  return (
    <>
      <p>
        <strong>Estimate.</strong> Assume 2,000 events a second, 100 bytes each as stored, one day partition, and 4 writers that each get data every interval and write one file per commit.
      </p>
      <Rows
        label="One day at two commit intervals"
        head={["A day", "1 minute", "5 minutes"]}
        rows={[
          ["Commits", n(one.commits), n(five.commits)],
          ["Files", n(one.files), n(five.files)],
          ["About per file", `${one.megabytes} MB`, `${five.megabytes} MB`],
          ["Snapshots kept over 5 days", n(snapshotsKept(1)), n(snapshotsKept(5))],
        ]}
      />
      <ul>
        <li>One minute of rides is <code>2,000 x 60 x 100</code> = {perCommit(2000, 100, 1)} MB, split over 4 writers.</li>
        <li>A day is about {whole.gigabytes} GB, which at the 512 MB (536,870,912 bytes) target would be at least {whole.files} files.</li>
        <li>The snapshot rows count this one writer alone; compaction and other writes add more.</li>
      </ul>
      <p>
        At ten times the traffic, files get larger rather than more numerous only while the writer count is fixed and the files stay below the target size. By our judgement the first limit you meet is the number of files and snapshots you have to plan for and clean up.
      </p>
    </>
  );
}

const BROKEN = [
  [
    "Commits stop while checkpoints succeed",
    "elapsedSecondsSinceLastSuccessfulCommit climbs. Source offsets move and the table does not.",
    "Find the commit error and restart from the checkpoint. Then compare event ids with the dock reports to find any gap.",
  ],
  [
    "Reads slow down over weeks",
    "Files per partition and the snapshot count climb.",
    "Compact, rewrite manifests and expire snapshots, keeping the Flink job's last one. Then lengthen the interval if readers can wait.",
  ],
  [
    "Cleanup removed something the Flink job needed",
    "By our expectation, the restart fails or later commits are wrong.",
    "Prevent it: keep the job's last snapshot and use a long orphan age. If it is already damaged, our plan is to rebuild into a new table from the retained source. Stop the old writer, let the new one catch up, and compare before switching.",
  ],
  [
    "Compaction keeps failing against the writer",
    "The compaction job reports commit errors.",
    "Compact partitions the stream has mostly finished, rerun, and consider partial progress. Leave the commit check on.",
  ],
  [
    "The job was down longer than the topic's retention",
    "The job's saved offset is older than the earliest one the topic still holds, and dock reports do not match.",
    "Reload from another copy, such as a dock resend, and never mark those hours final until the check passes.",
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
  ["How fresh can this table be?", "About the commit interval plus the time the commit takes. A shorter interval costs more files.", "Real-time."],
  ["The job is green and the table is stale. What now?", "Check the age of the last successful commit and the commit errors.", "Restart Kafka."],
  ["Why compact if the files are only a few MB for a while?", "Each file costs something to open and to plan around, so count them.", "Storage is cheap."],
  ["Is the 09:00 hour complete?", "A commit does not say so. It takes a list from the source side, or a reconciliation against it.", "The watermark passed."],
  ["Exactly once, so no duplicates?", "Exactly once for the records the sink reads. A producer resend is a new record.", "Yes."],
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
