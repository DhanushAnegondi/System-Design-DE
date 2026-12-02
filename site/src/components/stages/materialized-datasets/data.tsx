// The lesson's tables and code cards (content/claims/p27.md). Card text is cut from the capture's own copy of the
// SQL file the PostgreSQL run executed, so nothing is retyped (W16; tests/component/materialized-datasets).
import { CodeCard, Rows } from "@/components/page/data-blocks";
import capture from "@/generated/patterns/p27.json";

const [, ...split] = capture.sql["cards.sql"].replace(/\r\n/g, "\n").split(/^-- step: (\w+)\n/m);
const SQL: Record<string, string> = {};
for (let i = 0; i < split.length; i += 2) SQL[split[i]] = split[i + 1].trimEnd();

/** What each card is for. */
const CAPTIONS: Record<string, string> = {
  views: "PostgreSQL 16: a plain view, a stored copy with a unique index, and a log of when each summary was refreshed",
  refresh_job: "Refresh without locking readers out, and record when it started",
  marks: "Triggers write one change mark per changed row, in the writer's own transaction",
  incremental_job: "Claim the waiting marks, then redo only those days",
  rebuild: "Recompute every day, under the same lock as the job",
  compare: "Days where the summary differs from a fresh total and no mark is waiting",
  checks: "How old each summary is, and how many marks are waiting",
  shortcut_unique_marks: "Do not copy: one mark a day, run after the triggers above, loses changes",
  shortcut_compute_first: "Do not copy: adding up before claiming the marks loses changes",
};

export function Card({ step }: { step: string }) {
  if (!SQL[step]) throw new Error(`<Card step="${step}">: no card of that name`);
  return (
    <CodeCard lang="sql" caption={CAPTIONS[step]}>
      {SQL[step]}
    </CodeCard>
  );
}

type Days = (string | number)[][];
const day = (date: string | number) => String(date).slice(5);
/** "03-01: 101, 1455" for one day of a captured summary; undefined when the day has no row. */
const of = (summary: Days, wanted: string, words = false) => {
  const row = summary.find(([date]) => day(date) === wanted);
  return row && `${wanted}: ${row[1]}${words ? " rides" : ""}, ${Number(row[2])}`;
};

export function MarkedDays() {
  const { insert, fare_update: fare, day_move: move, delete_day: gone } = capture.marks;
  const row = (change: string, marks: string, after: string) => ({ Change: change, "Days marked": marks, "Summary after the job": after });
  return (
    <Rows
      caption="What each change marks, and the summary after the job"
      rows={[
        row("add a ride of 10 on 03-03", insert.marks.map(day).join(", "), of(insert.summary, "03-03", true)!),
        row("fare 5 to 25, on 03-01", `${day(fare.marks[0])}, twice`, of(fare.summary, "03-01", true)!),
        row("a ride of 5 moves, 03-02 to 03-01", [...move.marks].reverse().map(day).join(" and "), `${of(move.summary, "03-01")}; ${of(move.summary, "03-02")}`),
        row("delete all of 03-03", `${day(gone.marks[0])}, ${gone.marks.length} marks`, of(gone.summary, "03-03") ?? "no row for 03-03"),
      ]}
    />
  );
}

export function WhichOne() {
  const row = (when: string, choose: string, price: string) => ({ "Your situation": when, Choose: choose, Price: price });
  return (
    <Rows
      caption="Which one fits"
      rows={[
        row("cheap query, or must be current", "plain view", "every read pays"),
        row("small enough to redo inside the interval", "full refresh", "grows with history"),
        row("counts and sums, busy table, change feed", "stream and task", "a lost feed means a rebuild"),
        row("max, distinct, old-day fixes", "redo changed groups", "needs reliable marks"),
        row("platform should schedule it", "dynamic table or materialized view", "its limits, lag and bill"),
      ]}
    />
  );
}

const [PER_DAY, DAYS_KEPT, EVERY_MINUTES, ROWS_A_SECOND] = [200_000, 730, 5, 2_000_000];
const n = (value: number) => value.toLocaleString("en-US");

export function RowsRead() {
  const all = PER_DAY * DAYS_KEPT;
  const runs = (24 * 60) / EVERY_MINUTES;
  const today = PER_DAY / 2;
  const seconds = all / ROWS_A_SECOND;
  const row = (way: string, run: string, aDay: string) => ({ "Way to refresh": way, "Rows read a run": run, "Rows read a day": aDay });
  return (
    <>
      <p>
        Estimated, assuming {n(PER_DAY)} rides a day, 2 years kept, a refresh every {EVERY_MINUTES} minutes ({runs} a day), an index on the day, changes to today only and a full scan at {n(ROWS_A_SECOND)} rows a second.
      </p>
      <Rows
        caption="Rows read to keep the summary true"
        rows={[
          row("full refresh", n(all), `about ${Math.round((all * runs) / 1e9)} billion`),
          row("redo today's group", `${n(today)} on average`, `about ${(today * runs) / 1e6} million`),
          row("add the changes", "the new changes", `about ${n(PER_DAY)}`),
        ]}
      />
      <p>
        A full refresh then takes about {seconds} seconds of the {EVERY_MINUTES * 60} between runs. That is the first limit you meet: at ten times the rides it needs about {seconds * 10} seconds, longer than the interval.
      </p>
    </>
  );
}
