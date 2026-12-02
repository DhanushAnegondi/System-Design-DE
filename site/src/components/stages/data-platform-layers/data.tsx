// The tables, the estimate, the failures and the follow-ups. Wording is content/claims/e1.md.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { minutes, rounds } from "./rules";

export const Layers = () => (
  <Rows
    caption="What each layer owns, and what we expect when it is down"
    rows={[
      { Layer: "Storage", Owns: "the bytes", "Does not decide": "which files are the table", "If it is down": "nothing reads or writes" },
      { Layer: "Table format and catalog", Owns: "table names, current metadata, the commit", "Does not decide": "when a job runs", "If it is down": "engines using it cannot load or commit" },
      { Layer: "Compute", Owns: "reading, transforming, writing files", "Does not decide": "what is published until it commits", "If it is down": "its jobs and queries wait; another engine on the same catalog can still read; committed data stays" },
      { Layer: "Orchestrator", Owns: "start, order, retry, task record", "Does not decide": "whether the data is right", "If it is down": "nothing new starts; tables stay queryable through the other parts" },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="Assemble the layers, or buy them together"
    rows={[
      { Choice: "Layers you assemble", "What it is": "Object storage, a table format, a catalog, an engine and an orchestrator, each yours to run", "Choose it when": "several engines must write or read the same tables" },
      { Choice: "One bundled service", "What it is": "Snowflake: one service that holds the data and runs the SQL", "Choose it when": "one SQL engine serves the readers and you want fewer parts to run" },
      { Choice: "Bundled service, your storage", "What it is": "Snowflake running the SQL over Iceberg tables", "Choose it when": "you want Snowflake to run the SQL but keep the files outside it" },
    ]}
  />
);

export const GuardCases = () => (
  <Rows
    caption="What our job does with the stored row for the day"
    rows={[
      { "Stored version": "Higher than this run's", "Stored result": "Any", "The job": "Write nothing; the task succeeds and logs stale version" },
      { "Stored version": "Same as this run's", "Stored result": "Same rides and mark", "The job": "Nothing to do; the task succeeds" },
      { "Stored version": "Same as this run's", "Stored result": "A different result, or more than one row", "The job": "Alert, fail the task, write nothing; the stored rows stay until a person decides" },
      { "Stored version": "Lower, or no row", "Stored result": "Any", "The job": "Overwrite the day in one Iceberg commit that validates from the snapshot read" },
    ]}
  />
);

const LOADS = 500;
const EACH = 6;
const row = (limit: number, name: string) => ({
  "Tasks at once": name,
  Rounds: `${LOADS} / ${limit}, rounded up = ${rounds(LOADS, limit)}`,
  Minutes: `${rounds(LOADS, limit)} x ${EACH} = ${minutes(LOADS, limit, EACH)}`,
});

export const Sizes = () => (
  <>
    <p>
      <strong>Estimated, assuming</strong> 500 independent loads of 6 minutes, each into its own table, in one Dag run, with nothing else running, one scheduler and an executor with at least 32 free task slots.
    </p>
    <Rows caption="Size estimate: 500 loads" rows={[row(16, "16 running tasks per Dag run, the default"), row(32, "32, set with max_active_tasks")]} />
    <p className="mt-4">
      At 32 the Dag reaches parallelism, which is 32 per scheduler. The default pool&apos;s 128 slots are not reached. The catalog, compute and storage must also take 32 loads at once.
    </p>
  </>
);

const BROKEN = [
  ["The input list is missing and old code publishes 0", "A row count against the list: the day shows 0 and no list names it.", "Stop that job, delete the day's row in one commit so it reads not loaded, and run the guarded job when the list arrives."],
  ["A retried task appends the day again", "The day's rides are doubled and it has more than one row.", "Stop the appending code. A person replaces the day with one row from the newest list version, in one commit, and the task then uses the guarded overwrite."],
  ["An old rerun overwrites a correction", "The stored input version is below the newest list.", "Make the job refuse a lower version, then run the newest version again. A day older than 7 days waits for a person to start it."],
  ["Two runs write one day at the same time", "One of the two fails commit validation.", "That job rereads the day's row and applies the rule again. Capping max_active_runs in one Dag does not stop another writer."],
  ["A job dies after writing files", "Files in storage that no snapshot points at.", "Run it again. Remove the leftover files later with orphan removal, minding its retention warning."],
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
  ["The task succeeded. Is the data published?", "Check the table's current snapshot and the day's stored version. A task record is the orchestrator's, not the table's.", "Yes."],
  ["Can the orchestrator guarantee no double writes?", "No. The write itself must refuse duplicates and older versions.", "Set retries to 0."],
  ["Why not pass the data between tasks?", "Write it to storage and pass the path and the version.", "Use XCom."],
  ["Files are in storage. Do you still need a catalog?", "Files are not a table. Something must name the current set and swap it in one step.", "Only for search."],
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
