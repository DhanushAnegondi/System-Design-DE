// The tables, query and numbers the lesson names. Rows come from the PostgreSQL run; the heartbeat count and the
// state sizes are arithmetic held under the capture's `simulation` key.
import { Code, Rows } from "@/components/page/data-blocks";
import { stripSqlComments } from "@/lib/sql";
import { capture, EVENTS, visitsOf, type Visit } from "./scenes";

const n = (value: number) => value.toLocaleString("en-US");
const size = (bytes: number) => (bytes >= 1e9 ? `${bytes / 1e9} GB` : `${bytes / 1e6} MB`);
const count = (events: number) => `${events} ${events === 1 ? "event" : "events"}`;
const said = (v: Visit) => `${v.start} to ${v.end} (${count(v.events)})`;
/** "a, b and c" */
const list = (parts: string[]) => (parts.length < 3 ? parts.join(" and ") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);

export const Inputs = () => (
  <Rows
    caption="Rider u1's events, in the order they reach us"
    rows={[...EVENTS].sort((a, b) => Number(a.late) - Number(b.late)).map((e) => ({ event: e.id, "time on the phone": e.time, arrives: e.late ? "later (late)" : "first batch" }))}
  />
);

export function Boundary() {
  const { ten_or_more_starts_new: ours, more_than_ten_starts_new: other } = capture.s9;
  const visits = (rows: typeof ours) => `${rows.length} ${rows.length === 1 ? "visit" : "visits"}`;
  return (
    <Rows
      caption="Rider u2: events at 10:00 and 10:10"
      rows={[
        { "the rule": "10 minutes or more starts a new visit (ours)", result: visits(ours) },
        { "the rule": "only more than 10 minutes does", result: visits(other) },
      ]}
    />
  );
}

export const StepsTable = () => (
  <Rows
    caption="The three steps for rider u1"
    rows={EVENTS.map((e) => ({ event: e.id, time: e.time, "time before": e.previous ?? "none", "new visit?": String(e.starts), "visit number": String(e.visit) }))}
  />
);

/** One "-- step: name" statement of the committed file, as run, without its comments. */
const statement = (name: string) => stripSqlComments(capture.sql["steps.sql"].split(`-- step: ${name}\n`)[1].split("-- step:")[0]).trim();

export const SessionSql = () => <Code>{statement("three_steps")}</Code>;
export const WindowSql = () => <Code>{statement("windows")}</Code>;
export const DeleteSql = () => <Code>{statement("delete_sessions").split("\nRETURNING")[0]}</Code>;

export function Reruns() {
  // Short on purpose: the cell says how many visits and how big, the times are on the time line above.
  const u1 = (rows: (string | number)[][]) => {
    const visits = visitsOf(rows, "u1");
    return `${visits.length} ${visits.length === 1 ? "visit" : "visits"}: ${list(visits.map((v) => String(v.events)))} events`;
  };
  const { s5, s6, s7, s8 } = capture;
  const rows: [string, string][] = [
    ["The late batch runs a second time", u1(s5.batch_two_twice)],
    ["e5 is delivered again", u1(s5.e5_delivered_again)],
    ["e5 comes back saying 09:17", `${u1(s6.sessions)}. The ${s6.held[0][2]} copy is held`],
    ["The run dies after the delete and before the insert", `${u1(s8.sessions_after_failure)}, unchanged. Rerun: ${u1(s8.sessions_after_rerun)}`],
    ["e5 is erased", u1(s7.sessions)],
  ];
  return <Rows caption="What happens to rider u1's visits" rows={rows.map(([what, after]) => ({ "what happens": what, "visits afterwards": after }))} />;
}

export function Heartbeat() {
  const h = capture.simulation.heartbeat;
  return (
    <p>
      One event every {h.every_minutes} minutes for a whole day is {n(h.events)} events in {h.sessions} visit.
    </p>
  );
}

export function Estimate() {
  const e = capture.simulation.estimate;
  return (
    <>
      <p>
        Estimated, assuming 1,000 events a second, 200 bytes each, kept for 20 minutes: holding every raw event takes about {size(e.raw_bytes)}. Holding one 200-byte running value for each of 50,000 open visits takes {size(e.running_bytes)}.
      </p>
      <p>
        At ten times the traffic and ten times the open visits those become {size(e.ten_times_raw_bytes)} and {size(e.ten_times_running_bytes)}. The engine&apos;s own overhead comes on top.
      </p>
    </>
  );
}

export const PracticeEvents = () => (
  <Rows
    caption="Rider u9's events, batch by batch"
    rows={[
      { batch: "1", "event times": "12:00, 12:08, 12:30, 12:35" },
      { batch: "2 (late)", "event times": "12:19" },
      { batch: "3 (later still)", "event times": "12:14" },
    ]}
  />
);

export function PracticeAnswer({ only }: { only: 1 | 2 | 3 | 4 }) {
  const p = capture.practice;
  const visits = (rows: (string | number)[][]) => list(visitsOf(rows, "u9").map(said));
  if (only === 1) return <p>Two visits: {visits(p.batch_1)}. From 12:08 to 12:30 is 22 quiet minutes.</p>;
  if (only === 2) {
    return (
      <p>
        Three visits: {visits(p.batch_2)}. The 12:19 event is 11 minutes after 12:08 and 11 minutes before 12:30, so it stands alone.
      </p>
    );
  }
  if (only === 3) {
    return (
      <>
        <p>Two visits: {visits(p.batch_3)}.</p>
        <p>
          The run deletes the visits that started at {list(p.batch_3_deleted.map((r) => r[1]))} and inserts the joined one. The 12:30 visit is left alone, because it starts after 12:24, ten minutes after the new event.
        </p>
      </>
    );
  }
  return (
    <p>
      Back to three visits: {visits(p.erased)}. Erasing an event is a change too, so the same rule runs around its time.
    </p>
  );
}
