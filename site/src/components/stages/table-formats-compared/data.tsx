// The page's comparison, choices, repairs, follow-ups and sizing arithmetic. The wording of each is
// content/claims/a5.md.
import { Reveal } from "@/components/page/reveal";
import { Rows } from "@/components/page/data-blocks";
import { COMMIT_MINUTES } from "./scenes";

const line = (question: string, iceberg: string, delta: string, hudi: string) => ({ "": question, Iceberg: iceberg, "Delta Lake": delta, Hudi: hudi });

export const Compare = () => (
  <Rows
    caption="Five questions, three formats"
    rows={[
      line("Current table named by", "catalog pointer", "numbered log beside the data (a catalog-managed table: its catalog)", "timeline"),
      line("Row changes by key", "MERGE; the writer must keep keys unique", "MERGE; optional deletion vectors", "upsert with a key index"),
      line("Changed rows for jobs", "appends by incremental read; changelog view", "change data feed, switched on first", "incremental query"),
      line("Cleanup rule", "expiry: 5-day max snapshot age; keeps referenced and a minimum count", "VACUUM: 7-day default for unused data files; log kept separately", "count-based policy: 10 commits by default"),
      line("Change layout later", "partition evolution", "liquid clustering", "not compared here"),
    ]}
  />
);

const choice = (format: string, when: string, stops: string) => ({ "Start with": format, "When this decides": when, "Stops being right when": stops });

export const Choose = () => (
  <Rows
    caption="Where we would start"
    rows={[
      choice("Hudi, merge-on-read", "frequent keyed writes, and a job needs the latest state of each inserted or updated key", "nobody owns compaction and cleaning, or several independent writers are required"),
      choice("Iceberg", "several engines read through a shared catalog, and the partition grain will change", "a needed engine or version cannot read or write it as you need"),
      choice("Delta Lake", "a Spark team that wants the log beside the data, with daily merges", "several drivers write to S3 without multi-writer support, or a needed engine cannot read it"),
    ]}
  />
);

const number = (value: number) => value.toLocaleString("en-US");

export function Sizing() {
  const perDay = 60 * 24;
  const kept = 10;
  return (
    <>
      <p>Estimated, assuming one commit a minute:</p>
      <ul>
        <li>
          {number(perDay)} commits a day, and {number(perDay * 30)} in 30 days.
        </li>
        <li>
          Hudi, keeping the latest {kept} commits, then holds about {kept} minutes of history.
        </li>
        <li>Iceberg and Delta clean by age, so old versions pile up with the commit rate until cleanup runs.</li>
        <li>
          Committing every {COMMIT_MINUTES} minutes instead means {number(perDay / COMMIT_MINUTES)} commits a day.
        </li>
      </ul>
    </>
  );
}

export function Trap() {
  const every = 60;
  const span = (commits: number) => commits * COMMIT_MINUTES;
  const missed = 2 * every;
  const ours = 36;
  return (
    <>
      <p>
        Estimated, assuming Hudi&apos;s keep-latest-commits cleaning policy and a steady commit every {COMMIT_MINUTES} minutes:
      </p>
      <ul>
        <li>
          Keeping 10 commits holds about {span(10)} minutes. Billing reads every {every} minutes, so the point it starts from can already be cleaned.
        </li>
        <li>
          {every / COMMIT_MINUTES} commits holds about {span(every / COMMIT_MINUTES)} minutes, which leaves nothing to spare.
        </li>
        <li>
          One missed run makes a gap of about {missed} minutes, or {missed / COMMIT_MINUTES} commits.
        </li>
        <li>
          Our choice is {ours} commits, about {span(ours)} minutes.
        </li>
      </ul>
      <p>
        Count all the commits the cleaner counts, leave room to catch up and for bursts, and check that billing&apos;s starting point is still available.
      </p>
    </>
  );
}

const BROKEN = [
  [
    "Two drivers write one Delta table on S3",
    "In the default setup the transaction guarantee no longer holds. Compare row counts per key with the source to find damage.",
    "Send writes through one driver, or set up multi-writer support before running two. Repair the data from the source, comparing key by key.",
  ],
  [
    "Cleanup removes what a reader needs",
    "Time travel or a long job fails, or the hourly reader cannot read from its last position.",
    "Keep history longer than the longest gap, and check the reader's starting point is still there. For a lost range, reload from the source and compare key by key. Deleted files do not come back when you change the setting.",
  ],
  [
    "The changed-rows reader uses the wrong feature",
    "Updates or deletes are missing downstream, and totals drift for some keys.",
    "Iceberg: use the changelog view, not the incremental read, which returns appends only. Delta: if every past change matters, backfill from a kept source of changes before enabling the change data feed. A snapshot of the table today can backfill current state only.",
  ],
  [
    "A table feature an older engine cannot read",
    "That engine can no longer read the table once the feature is on, as with Delta deletion vectors.",
    "Check every reader's support before you enable a feature. Do not assume you can switch it back off.",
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
    "Why not just Parquet files?",
    "A folder cannot change several files at once, keeps no agreed list of current files, and does not keep two writers safe.",
    "Parquet has no schema.",
  ],
  [
    "Which format is best?",
    "Name the deciding requirement first, then the default that costs least for it, then what would change your answer.",
    "Iceberg, it is the standard.",
  ],
  [
    "A downstream job needs changes only. What do you check?",
    "Which change feature the format has, whether updates and deletes appear in it, whether it must be enabled first, and how long its history stays.",
    "Filter by an updated-at column.",
  ],
  [
    "Can two jobs write at once?",
    "Yes, with different conditions. Iceberg: one commit wins the catalog swap and the other can usually retry. Delta: a conflicting write fails, and S3 has its own setup rule. Hudi: only in a multi-writer mode, and its docs call file-level multi-writer optimistic concurrency control \"currently experimental\".",
    "They are all ACID.",
  ],
  [
    "Can we switch format later?",
    "Plan it as a migration and compare key by key. UniForm can let Iceberg clients read a Delta table, with its limits.",
    "Just convert the metadata.",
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
