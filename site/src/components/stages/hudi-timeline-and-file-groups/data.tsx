// The page's comparison, repairs, follow-ups and sizing arithmetic. The wording of each is content/claims/a4.md.
import { Reveal } from "@/components/page/reveal";
import { Rows } from "@/components/page/data-blocks";

const type = (question: string, cow: string, mor: string) => ({ "": question, "Copy-on-write": cow, "Merge-on-read": mor });

export const Types = () => (
  <Rows
    caption="The two table types side by side"
    rows={[
      type("An update", "new base file", "added to a log"),
      type("Snapshot query reads", "latest base files", "base files merged with logs"),
      type("Write latency", "higher", "lower"),
      type("Query latency", "lower", "higher"),
      type("Compaction", "not applicable", "needed"),
    ]}
  />
);

const number = (value: number) => value.toLocaleString("en-US");

export function Cost() {
  const rides = 1000;
  const fileMb = 120;
  const recordKb = 1;
  const cowGb = (rides * fileMb) / 1000;
  const morMb = (rides * recordKb) / 1000;
  return (
    <>
      <p>
        Estimated, assuming {number(rides)} rides to update, each in a different file group, with {fileMb} MB base files and {recordKb} kB a changed record (decimal units):
      </p>
      <ul>
        <li>Copy-on-write writes about {cowGb} GB of new base files for this one batch.</li>
        <li>Merge-on-read appends about {morMb} MB of records to logs, before log overhead. It pays at compaction, which rewrites those groups once, however many batches touched them before.</li>
        <li>Ten times the rides, still one per group: about {(cowGb * 10) / 1000} TB a batch against about {morMb * 10} MB.</li>
        <li>If all {number(rides)} rides sit in one file group, copy-on-write rewrites just one file.</li>
      </ul>
    </>
  );
}

export function Retention() {
  const kept = 10;
  return (
    <p>
      Estimated, assuming steady commits and {kept} retained: one commit every 10 minutes keeps about {kept * 10} minutes of old slices. One a minute keeps only about {kept} minutes.
    </p>
  );
}

const BROKEN = [
  [
    "Compaction falls behind",
    "Log files pile up in each file group, and read-optimized answers trail snapshot answers.",
    "Give compaction more resources or run it more often. Check on the timeline that compactions reach COMPLETED.",
  ],
  [
    "A long query fails after cleaning",
    "A long job stops because a file it planned to read has been cleaned away.",
    "Keep enough commits to cover your longest query: its run time divided by the shortest usual time between commits, plus a margin. Then run it again.",
  ],
  [
    "Two jobs write the same file group",
    "With optimistic concurrency control, one of the two commits does not succeed. Hudi calls its file-level form for multiple writers currently experimental.",
    "One writer is the safest choice. If you stay with two, they need an external lock provider and LAZY cleaning of failed writes. Do not just replay the commit that lost. Read the table again and check its rows against the app database: under commit-time ordering a replay is the later write, so it can put an older fare over the winner's. Refresh or drop out-of-date rows and deletes before you retry. With event-time ordering the higher ordering value wins, but test equal values and deletes on your own table. With SINGLE_WRITER, do not run two.",
  ],
  [
    "A late change replaces a newer fare",
    "A fare in the table moves backwards against the app database.",
    "This needs an ordering field, chosen when the table is created. Do not switch the mode on a table that orders by commit time. Our repair: build a new table with the field from the app database, since the old table may already hold the wrong fare. Catch it up, compare by ride_id, then point readers at it.",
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

const FOLLOW_UPS = [
  [
    "Which table type for a feed of database changes?",
    "Merge-on-read if updates are frequent and write delay matters, with compaction planned and a clear choice of which query type readers use.",
    "Merge-on-read is faster.",
  ],
  [
    "Dashboards show older fares than an ad hoc query. Why?",
    "They likely use read-optimized queries on merge-on-read. A refund that sits only in a log shows in a snapshot query once committed, and in a read-optimized query after compaction writes it into a base file.",
    "It must be caching.",
  ],
  [
    "What does the timeline give you?",
    "Which actions were requested, are in flight or completed, and when. Readers see committed data only, and it is the first place to look after a failed job.",
    "It is just a log file.",
  ],
  [
    "How do you stop a late event overwriting a newer one?",
    "An ordering field with event-time ordering, set when the table is created.",
    "Put the events in order in the queue.",
  ],
  [
    "Can two jobs write the same table?",
    "Not with SINGLE_WRITER. With optimistic concurrency control, which the 1.2.1 docs call currently experimental for multiple writers, you add an external lock and LAZY cleaning, and one writer loses on the same file group. Prefer one writer, or test hard. A non-blocking mode exists too, with narrower support.",
    "Hudi handles it.",
  ],
] as const;

export const FollowUps = () => (
  <>
    {FOLLOW_UPS.map(([question, strong, weak]) => (
      <Reveal key={question} label={question}>
        <p>Strong: {strong}</p>
        <p>Weak: {weak}</p>
      </Reveal>
    ))}
  </>
);
