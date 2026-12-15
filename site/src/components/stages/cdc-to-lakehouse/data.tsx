// The guard table, the choice table, the sizing, the failures and the follow-ups. Wording is content/claims/f3.md.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { changeRowsPerDay, gigabytesPerYear, megabytes, rowsPerRun, runsPerDay, worstWaitMinutes } from "./rules";

export const Guard = () => (
  <Rows
    caption="How the guard decides each change row for ride r9"
    rows={[
      { "Change row arrives": "update at 120, fare 4.00", Result: "Stored position 100. Applied: it becomes 120" },
      { "Change row arrives": "the same update again", Result: "Stored position 120. Ignored: not higher, and history already holds (r9, 120)" },
      { "Change row arrives": "delete at 140", Result: "Stored position 120. Applied: a tombstone at 140" },
      { "Change row arrives": "insert at 100, delivered late", Result: "Stored tombstone at 140. Ignored: 100 is below 140, so the ride stays deleted" },
      { "Change row arrives": "insert of r9 again at 160", Result: "Stored tombstone at 140. Applied: 160 is higher, so the ride is live again" },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="Three ways to bring the changes into a table"
    rows={[
      { Choice: "Stream and task in the warehouse", "Right when": "The changes already land there, and SQL is enough", "What it costs": "A wait of the schedule plus the run, and one task as the only writer" },
      { Choice: "A managed connector", "Right when": "You want the copy maintained for you and can live with its limits", "What it costs": "A key for each table. An unsupported change stops that table" },
      { Choice: "A Spark or Flink job into Iceberg or Delta", "Right when": "The changes already flow through Kafka, or the lake table must be written outside the warehouse", "What it costs": "Another system to run" },
    ]}
  />
);

const count = (n: number) => n.toLocaleString("en-US");
const RIDES = 200_000;
const PER_RIDE = 3;
const CORRECTED = 0.02;
const INTERVAL = 5;
const BYTES = 300;
const rowsADay = changeRowsPerDay(RIDES, PER_RIDE, CORRECTED);
const runs = runsPerDay(INTERVAL);
const mbADay = megabytes(rowsADay, BYTES);

export const Sizes = () => (
  <>
    <p>
      <strong>Estimated, assuming</strong> {count(RIDES)} rides a day, {PER_RIDE} change rows each (start, end, fare), {CORRECTED * 100}% of rides corrected once, a task every {INTERVAL} minutes and {BYTES} bytes a payload.
    </p>
    <Rows
      caption="Change rows, runs and storage for one day and one year"
      rows={[
        { Quantity: "Change rows a day", Result: `${count(RIDES)} x ${PER_RIDE} + ${CORRECTED * 100}% x ${count(RIDES)} = ${count(rowsADay)}` },
        { Quantity: "Task runs a day", Result: `${count(1_440)} / ${INTERVAL} = ${count(runs)}` },
        { Quantity: "Rows in a run, on average", Result: `${count(rowsADay)} / ${runs} = ${count(rowsPerRun(rowsADay, runs))}` },
        { Quantity: "Change log a day", Result: `${count(rowsADay)} x ${BYTES} bytes = ${mbADay.toFixed(1)} MB` },
        { Quantity: "Change log a year", Result: `${mbADay.toFixed(1)} MB x 365 = ${gigabytesPerYear(Number(mbADay.toFixed(1))).toFixed(1)} GB` },
      ]}
    />
    <p className="mt-4">
      The change log is kept, not trimmed, because the repair for a stale stream relies on it. If it is ever trimmed, trim only rows at or below the control row&apos;s applied position.
    </p>
    <Reveal label="Show the worst wait, and what ages the stream out">
    <p className="mt-4">
      Count the wait from when a change row lands in rides_changes, because the loader&apos;s own lag comes before that. A row that lands just after a run&apos;s transaction starts is not in that run, since its range ends at the transaction start. With a {INTERVAL}-minute interval and a 1-minute run starting at 0:00, the row is read by the 5:00 start and applied by 6:00: about {worstWaitMinutes(INTERVAL, 1)} minutes.
    </p>
    <p className="mt-4">
      A longer run skips starts, so a change waits for the first start after the current run ends, and then for a run. With a 7-minute run, the 5:00 start is skipped, the next start is 10:00 and it finishes at 17:00: about {worstWaitMinutes(INTERVAL, 7)} minutes.
    </p>
    <p className="mt-4">
      If the task stops, the stream goes stale when its offset leaves the data retention period of rides_changes, the stream&apos;s table. When that period is under 14 days, Snowflake extends it to the offset, up to 14 days by default. A task that keeps failing suspends itself after the set number of consecutive failures. Alert on the suspension, not on the staleness.
    </p>
    </Reveal>
  </>
);

const BROKEN = [
  [
    "The task is suspended and the stream ages out",
    "The control row's applied time stops moving while the stream has rows, and the task history shows the suspension.",
    "Fix the cause and resume the task. If the stream is stale, create a new stream on rides_changes first, then have the task apply every change row whose key and position are not yet in history, straight from rides_changes, which still holds them. The guard absorbs the overlap with the new stream. No source reload is needed.",
  ],
  [
    "The loader stops, by an outage or an unsupported schema change",
    "The gap between the source's newest updated_at and the change log's grows while the task stays green.",
    "Restart the loader from its slot if its wal_status is not lost, and the guard makes the catch-up safe. If the slot was lost, or capture must restart from a new snapshot, use the reload rule.",
  ],
  [
    "A delete never arrives, because the table has no key or the source was truncated",
    "The source count at log point P is below the count of keys live at P in history.",
    "Give the table a key, reload that table with the reload rule, and keep the count check.",
  ],
  [
    "An older or resent change overwrites a newer row",
    "A current row's position is lower than its latest history position.",
    "The guard prevents it. Rebuild the row from history.",
  ],
  [
    "A schema change fails the stream query",
    "The task fails with a column or NOT NULL error.",
    "Pause the loader, drain, change the table and the task so it reads the old and the new shape, and resume. Additive nullable changes need no drain.",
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
    "A change is delivered twice, or out of order. What happens?",
    "The position guard: apply only a higher position, with history keyed by (key, position). A resend after a slot restart is a no-op.",
    "We dedupe.",
  ],
  [
    "How do you handle deletes?",
    "A tombstone with a position, so older changes cannot bring the row back, and a physical delete only for erasure. Capture needs a key and misses TRUNCATE.",
    "Delete the row.",
  ],
  [
    "The source adds a column. What breaks?",
    "Nothing, if the change log keeps a payload and the columns are added in order. Rows that never change stay NULL until a backfill, and an incompatible type change stops that table.",
    "The pipeline adapts.",
  ],
  [
    "Why is the table minutes behind with a green task?",
    "The loader stopped. An empty stream looks healthy, and the gap between the source's newest change time and the change log's shows it. Or runs overrun and starts are skipped.",
    "The warehouse is slow.",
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
