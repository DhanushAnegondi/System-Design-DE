// M2's captured results (scripts/capture_grain.py, and the bike-share model it loads). Server side only.
import { TableCard } from "@/components/proto/tables/table-card";
import bikeShare from "@/generated/modeling/bike-share.json";
import load from "@/generated/modeling/grain-load.json";
import capture from "@/generated/modeling/grain.json";
import { stripSqlComments } from "@/lib/sql";

export { bikeShare, capture };

type Cell = string | number | boolean | null | string[];
export const q = capture.queries;
export const cells = (rows: unknown) => rows as Cell[][];
export const row = (rows: unknown, id: Cell) => cells(rows).find((r) => r[0] === id)!;

function Rows({ caption, columns, rows }: { caption: string; columns: string[]; rows: Cell[][] }) {
  return (
    <figure className="mt-4 flex min-w-0 flex-col gap-2">
      <figcaption aria-hidden="true">{caption}</figcaption>
      <TableCard
        caption={caption}
        columns={columns.map((key) => ({ key, label: key, kind: "text" as const, align: "left" as const }))}
        rows={rows.map((r) => Object.fromEntries(columns.map((key, i) => [key, String(r[i])])))}
        sortable={false}
        density="fixed"
        stack
        wrap
      />
    </figure>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="mt-4 rounded-md bg-plate p-3 font-mono text-mono-sm whitespace-pre-wrap">
      <code>{stripSqlComments(children).trim()}</code>
    </pre>
  );
}

const SHOWN = 5; // a table of example rows holds at most five (UX law MI-1)

export function Averages() {
  const all = cells(q.snapshot_avg.rows);
  return (
    <>
      <Code>{q.snapshot_avg.sql}</Code>
      <Rows
        caption={`Average bikes available, ${SHOWN} of ${all.length} stations`}
        columns={["station_id", "nights observed", "average"]}
        rows={all.slice(0, SHOWN).map(([station, observed, expected, average]) => [station, `${observed} of ${expected}`, average])}
      />
    </>
  );
}

/** The stations the five-row table leaves out, for the practice answer. */
export function RestAverages() {
  const rest = cells(q.snapshot_avg.rows).slice(SHOWN);
  return <p className="mt-4">{`The other ${rest.length} stations: ${rest.map(([station, observed, expected, average]) => `${station} ${average} (${observed} of ${expected} nights)`).join(", ")}.`}</p>;
}

export function Missing() {
  const read = (rows: unknown) => row(rows, "ST-02");
  const line = (label: string, [, observed, expected, average, sum]: Cell[]) => [label, `${observed} of ${expected}`, String(sum), average];
  return (
    <Rows
      caption="ST-02 with and without its last reading"
      columns={["case", "nights observed", "sum of readings", "average"]}
      rows={[line("all 14 nights", read(q.snapshot_avg.rows)), line("last night removed", read(q.snapshot_gaps.st02_last_night_removed.average))]}
    />
  );
}

export function Turnaways() {
  const all = cells(q.turnaway_count.rows);
  return (
    <>
      <Code>{q.turnaway_count.sql}</Code>
      <Rows caption={`Turned-away attempts, ${SHOWN} of ${all.length} stations`} columns={["station_id", "attempts", "members"]} rows={all.slice(0, SHOWN)} />
    </>
  );
}

export function FanOut() {
  const bikes = [20, 21, 22, 23];
  return (
    <>
      <Code>{q.mixed_grain_fanout.sql}</Code>
      <Rows
        caption="Rides and fares per bike, before and after joining the repairs"
        columns={["bike_key", "rides", "fares", "rows after join", "fares after join"]}
        rows={bikes.map((key) => {
          const [bike, , n, fare, , joined, joinedFare] = row(q.mixed_grain_fanout.rows, key);
          return [bike, n, fare, joined, joinedFare ?? "none: dropped"];
        })}
      />
    </>
  );
}

const reload = capture.reload;
export const sends = (["rev1", "rev1_again", "rev2", "rev1_late", "rev2_other"] as const).map((id) => {
  const [revision, count, answer] = cells(reload[id].results)[0];
  const [, stored, kept] = cells(reload[id].stored)[0];
  return { revision, count, answer: String(answer), stored: `${stored} (revision ${kept})` };
});

export const Reload = () => (
  <Rows
    caption="One station and night, sent five times in order"
    columns={["sent", "answer", "stored count"]}
    rows={sends.map((s, i) => [`${i + 1}. revision ${s.revision}, ${s.count} bikes`, s.answer, s.stored])}
  />
);

export function Walk() {
  const { turnaway_load: turned, milestones: pickup, disconnects: cut } = capture;
  return (
    <Rows
      caption="What each of the three loads answered"
      columns={["case", "station night", "turn-away", "pickup time"]}
      rows={[
        ["same input again", sends[1].answer, turned.rerun.outcomes[0], pickup.rerun.result],
        ["older input after newer", sends[3].answer, "no revisions", pickup.older.result],
        ["another value, same key", sends[4].answer, turned.other_content.outcomes[0], pickup.later.result],
        ["session closed before commit, resent", String(cells(cut.snapshot.retry)[0][2]), cut.turnaway.retry[0], cut.pickup_accept.retry],
      ]}
    />
  );
}

export const LoadSql = () => <Code>{load.sql}</Code>;

export function Repairs() {
  const found = bikeShare.queries.find((x) => x.id === "q06_repair_turnaround")!;
  return <Rows caption="Hours from report to return, returned repairs only" columns={["bike_type", "repairs", "still open", "average hours"]} rows={cells(found.rows)} />;
}
