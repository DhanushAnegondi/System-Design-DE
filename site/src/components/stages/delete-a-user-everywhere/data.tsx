// The tables of the page. The wording is content/claims/g7.md; the sizes and dates are arithmetic from the assumed inputs
// in rules.ts. Nothing here is run.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { ASK_RATE, OPEN_DAYS, RIDERS, SCALE, WITH_STEP, copySteps, openAtOnce, perRequestChecks, requestsADay, requestsAMonth } from "./rules";

const count = (n: number) => n.toLocaleString("en-US");
const PER_MONTH = requestsAMonth(RIDERS, ASK_RATE);
const OPEN = openAtOnce(PER_MONTH, OPEN_DAYS);

export const Size = () => (
  <Rows
    caption="Estimated, assuming 1,000,000 riders, 0.05% asking each month, 14 copies with a step and a check, and each request open 17 days"
    rows={[
      { quantity: "Requests a month", value: count(PER_MONTH) },
      { quantity: "Requests a day", value: `about ${requestsADay(PER_MONTH)}` },
      { quantity: "Copy steps a month", value: count(copySteps(PER_MONTH, WITH_STEP)) },
      { quantity: "Requests open at once", value: `about ${count(OPEN)}` },
      { quantity: "Checks a day, one pass for each copy", value: String(WITH_STEP) },
    ]}
  />
);

export const Scale = () => (
  <Rows
    caption="Estimated, with the same assumptions at 10 times the requests"
    rows={[
      { quantity: "Requests a month", now: count(PER_MONTH), "10 times": count(PER_MONTH * SCALE) },
      { quantity: "Requests open at once", now: count(OPEN), "10 times": count(openAtOnce(PER_MONTH * SCALE, OPEN_DAYS)) },
      { quantity: "Daily checks with one pass for each copy", now: String(WITH_STEP), "10 times": String(WITH_STEP) },
      { quantity: "Checks a day, one for each request and copy", now: count(perRequestChecks(OPEN, WITH_STEP)), "10 times": count(perRequestChecks(openAtOnce(PER_MONTH * SCALE, OPEN_DAYS), WITH_STEP)) },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="What to do with the data of a rider who asked"
    rows={[
      { choice: "Delete in every copy (ours)", "right when": "each copy can be reached or ends in time", "does not give": "an end for a longer clock: an exception" },
      { choice: "Take identity out of data we keep", "right when": "a record must stay, such as a payment", "does not give": "proof it is anonymous enough: a legal question" },
      { choice: "A key per rider, then delete it", "right when": "a backup must outlive the deadline", "does not give": "free reads: each read needs a key lookup" },
    ]}
  />
);

export const AppCopies = () => (
  <Rows
    caption="Copies next to the app"
    rows={[
      { copy: "App database", "delete step": "Delete the rows by id, then vacuum once the open transactions end", clock: "Hidden at commit; that vacuum frees the space but does not overwrite it", check: "No live row for the id" },
      { copy: "Database log", "delete step": "Wait until every replication slot has read past the delete", clock: "No end while a slot is stalled", check: "Every slot is past the delete" },
      { copy: "Cache", "delete step": "Delete the profile key at once and again one TTL later", clock: "The TTL, 10 minutes", check: "The key is not found" },
      { copy: "Search index, snapshots", "delete step": "Delete by id, rebuild from the app database, then drop the old index", clock: "14 days from the last snapshot of the old files", check: "No hit by id, old index gone and its snapshots expired" },
      { copy: "Database backups", "delete step": "Let the retention period end; after a restore, run the deletion list again", clock: "Retention period of 14 days", check: "The setting and the manual snapshot list match the registry" },
    ]}
  />
);

export const StreamCopies = () => (
  <Rows
    caption="Copies in the stream, the lake and the warehouse"
    rows={[
      { copy: "Kafka topics", "delete step": "Wait out both clocks: events leave with their log file", clock: "Two 168 hour periods, plus a 5 minute check and a 1 minute delay", check: "A read of the topic finds no record with the id" },
      { copy: "Raw files on S3", "delete step": "Write the file again without the rider; delete old versions by id", clock: "The first daily run after the request closes", check: "No file or version holds the id" },
      { copy: "Lake tables", "delete step": "Delete by id on Spark, expire snapshots, delete old file versions by id", clock: "Snapshots older than 5 days, by default", check: "No row, snapshot or version holds the id" },
      { copy: "Change log, connector tables", "delete step": "Delete by id, in each table, after the control row applied the delete", clock: "Time Travel, then Fail-safe", check: "No row for the id" },
      { copy: "Snowflake tables", "delete step": "Delete by id; in payments, swap the id for the token", clock: "Time Travel 1 day, then Fail-safe 7 days", check: "No row for the id" },
    ]}
  />
);

export const PipelineCopies = () => (
  <Rows
    caption="Copies our pipeline makes, and the rest"
    rows={[
      { copy: "dbt snapshot tables", "delete step": "Delete the rider's rows by key", clock: "The table's Time Travel, then Fail-safe unless transient", check: "No row for the id" },
      { copy: "Rollback schema and clones", "delete step": "Delete by key in each; replace a clone", clock: "Each copy's own Time Travel, then Fail-safe if it is permanent", check: "No row for the id in either" },
      { copy: "Query history, results", "delete step": "None: we cannot clean it, so our SQL filters by id, never by email", clock: "Results 24 hours; history shown for 1 year (our reading)", check: "An exception with an owner and an end date" },
      { copy: "Application logs", "delete step": "Let the retention period end; log lines carry the id and no email", clock: "Retention of 14 days, then up to 72 hours", check: "A search by id of the log groups, not the job's own, finds no line" },
      { copy: "Exports", "delete step": "Files expire by their delete-by date; an outside recipient gets a notice", clock: "The delete-by date; the recipient confirms", check: "No file on our storage; the recipient confirmed" },
    ]}
  />
);

export const Clocks = () => (
  <Rows
    caption="Estimated, assuming a request on 1 March at 10:00: when each clock for u42 ends (UTC)"
    rows={[
      { when: "1 March, 10:02 to 10:30", "what ends": "Hidden: app database, cache and search index 10:02, lake 10:05, warehouse 10:10. Cache key again 10:12. Vacuum by 10:30" },
      { when: "2 March", "what ends": "Raw files rewritten without u42. Persisted query results gone 10:10" },
      { when: "7 to 9 March", "what ends": "Lake table files 7 March 02:00. Fail-safe 9 March 10:10. Kafka not before 8 March 09:59" },
      { when: "15 March", "what ends": "Kafka by about 10:05. Restores to before the delete end 10:02. Last snapshot of old search files expires by 11:00" },
      { when: "16 March", "what ends": "The 1 March 03:00 database backup, the last with u42 as a live row, goes from 03:00" },
      { when: "18 March", "what ends": "Application logs by 10:00, the last clock of a deletable copy" },
    ]}
  />
);

export const Tables = () => (
  <Rows
    caption="What the design records"
    rows={[
      { table: "registry (a file)", "one row is": "a copy: its store, owner, the column that holds the rider id, delete step, clock and check" },
      { table: "deletion_list", "one row is": "a rider who asked: id, request time, open or closed" },
      { table: "erasure_requests", "one row is": "a request: rider id, opened time, deadline, and the state open, closed or complete" },
      { table: "erasure_copies", "one row is": "a request and a copy: state, expected end, verified time. Key: request and copy" },
      { table: "export_registry", "one row is": "an export: file, rider ids, destination and delete-by date" },
    ]}
  />
);

const BROKEN = [
  ["A restore brings u42 back", "the daily check on the restored store finds the id", "run the deletion list again after every restore, open and closed entries, so the request reopens. A restore means a backup, a Time Travel restore or clone from before the delete, or a swap back to the rollback schema"],
  ["A replay or backfill brings u42 back", "the check on the warehouse tables finds rows", "every load and backfill reads the list at the start of each batch; reopen the request and delete again"],
  ["A clock is longer than the deadline", "the settings check, or the request passes its deadline with a copy still waiting", "shorten the setting, and record an exception with its end date until then. Rows deleted longer ago than the new setting move into Fail-safe in the background, at a time Snowflake does not state, and rows deleted more recently first finish the new setting. So the exception ends no sooner than 7 days after the change, and its end date is our reading"],
  ["A snapshot table, a clone or the rollback schema still holds the rider", "the check on that table finds old rows", "delete by key in the snapshot table and the rollback schema, and replace the clone"],
  ["A store was never registered", "an auditor, or a search of column names, finds a rider id column with no registry row; the release check should have failed", "add the row, check in the store, and reopen the requests opened since the store existed"],
  ["A check read nothing because it failed", "the check shows unverified", "run it again, and never accept the empty result"],
] as const;

export const Faults = () => (
  <>
    {BROKEN.map(([what, notice, repair]) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}.</p>
        <p>Repair: {repair}.</p>
      </Reveal>
    ))}
  </>
);
