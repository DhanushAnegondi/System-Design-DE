// The lesson's tables and code cards (content/claims/a7.md). Counts, bytes, outcomes and the printed code and output
// are read from the capture; the estimate is computed from the sheet's stated assumptions (tests/component).
import { CodeCard, Rows } from "@/components/page/data-blocks";
import capture from "@/generated/patterns/a7.json";

const n = (value: number) => value.toLocaleString("en-US");

export function Printed() {
  return (
    <>
      <CodeCard lang="python" caption="Count live files, compact, then ask what cleanup would delete">
        {capture.printed.code}
      </CodeCard>
      <CodeCard lang="text" caption="What it prints: live files, files added by compaction, files a dry run lists">
        {capture.printed.output}
      </CodeCard>
    </>
  );
}

export function Sizes() {
  const row = (layout: string, { live_files, live_bytes }: { live_files: number; live_bytes: number }) => ({ Layout: layout, Files: n(live_files), Bytes: n(live_bytes) });
  return (
    <Rows
      stack={false}
      caption="The same 300 rides, as files"
      rows={[row("30 small appends", capture.c1), row("Written once", capture.c2), row("After compaction", capture.c3)]}
    />
  );
}

export function Stale() {
  const row = (before: string, run: { outcome: string; error: { type: string } | null; rows: number }) => ({
    "After the handle was opened": before,
    Compaction: run.error?.type ?? run.outcome,
    Rows: n(run.rows),
  });
  return (
    <Rows
      caption="Compacting from a handle opened earlier"
      rows={[
        row("10 rides appended to day 1", capture.c7a),
        row("another compaction finished", capture.c7b),
        row("one ride deleted", capture.c7c),
      ]}
    />
  );
}

// The sheet's assumptions (claim 21). Decimal MB; Spark's two settings are in bytes.
const [RIDES, RIDE_BYTES, TASKS, MINUTES] = [200_000, 1_000, 4, 1_440];
const [OPEN_COST, PARTITION_MAX] = [4_194_304, 134_217_728];
const DAY_MB = (RIDES * RIDE_BYTES) / 1_000_000;

export function Estimate() {
  const files = MINUTES * TASKS;
  const counted = files * OPEN_COST;
  const row = (what: string, result: string, working: string) => ({ Quantity: what, Result: result, Working: working });
  return (
    <>
      <p>
        Estimated, assuming {n(RIDES)} rides a day of 1 kB each ({DAY_MB} MB, decimal units), one write a minute and {TASKS} writer tasks that each write one file per write.
      </p>
      <Rows
        caption="One write a minute, 4 files a write"
        rows={[
          row("Files a day", n(files), "1,440 minutes x 4"),
          row("Files in 30 days", n(files * 30), "5,760 x 30"),
          row("Average file", `about ${((DAY_MB * 1000) / files).toFixed(1)} kB`, "200 MB / 5,760"),
          row("Open cost counted for one day", `about ${(counted / 1e9).toFixed(1)} GB`, "5,760 x 4,194,304 bytes"),
          row("Read partitions for that day", `at least about ${Math.ceil((counted + DAY_MB * 1e6) / PARTITION_MAX)}`, "(24.16 GB + 0.2 GB) / 134,217,728 bytes"),
        ]}
      />
      <p>
        The last two rows are a simplified model: if each file counts as its size plus 4 MB. Spark&apos;s planner has other inputs, so this is not the task count you will see.
      </p>
    </>
  );
}

export function Rewrite() {
  const hourly = Array.from({ length: 24 }, (_, i) => ((i + 1) * DAY_MB) / 24).reduce((a, b) => a + b);
  const row = (what: string, result: string) => ({ Choice: what, "For one day of rides": result });
  return (
    <>
      <p>
        Estimated, assuming rides arrive evenly, each hourly run rewrites all of today&apos;s files including its own earlier output, one {DAY_MB} MB compaction a day for the last two rows, cleanup run daily, and no branch, tag or minimum history holding old files.
      </p>
      <Rows
        caption="Bytes written and kept for 200 MB of rides a day"
        rows={[
          row("Rewritten, compact hourly", `${n(Math.round(hourly))} MB, ${hourly / DAY_MB} times`),
          row("Rewritten, compact once after close", `${DAY_MB} MB`),
          row("Extra stored, Iceberg 5-day expiry", `about ${(5 * DAY_MB) / 1000} GB`),
          row("Extra stored, Delta 7-day VACUUM", `about ${(7 * DAY_MB) / 1000} GB`),
        ]}
      />
    </>
  );
}

export function Choose() {
  const row = (choice: string, first: string, second: string) => ({ Choice: choice, "One way": first, "The other": second });
  return (
    <Rows
      caption="Three choices, and when each is right"
      rows={[
        row("fewer files or later", "write fewer, by a longer trigger or a shuffle before the write, if the added delay is acceptable", "keep the fast writes and compact later, if the delay is not acceptable"),
        row("who compacts", "auto compaction inside the write, if its extra run time is acceptable", "a separate job, if writes must not wait"),
        row("when", "once, a day after it closes: our usual pick", "while the day is open, only if today's readers need it: bytes are rewritten again"),
      ]}
    />
  );
}

export function Breaks() {
  const row = (broke: string, notice: string, repair: string) => ({ Break: broke, "How you notice": notice, "How you repair": repair });
  return (
    <Rows
      caption="What breaks, with the notice and repair we propose"
      rows={[
        row("Compaction or MERGE fails on the same files", "The losing job reports a conflict; if compaction failed, the file count does not fall, and if the MERGE failed, its corrections did not commit.", "Refresh the snapshot, then rerun the failed one. Compact closed days only, one maintenance job per table."),
        row("Storage rises after compaction", "Bytes on storage sit far above the table's live bytes.", "Schedule cleanup, keeping the retention your time travel and readers need."),
        row("Cleanup retention too short", "Readers or writers fail on a missing file.", "Stop cleanup. If you still need the version, recover the files from storage backup or versioning if you have it, else rebuild from the source. Restore the longer retention."),
        row("Compaction cannot keep up", "Files per partition rise run after run.", "Write fewer files, compact more often, or split the work by partition."),
      ]}
    />
  );
}
