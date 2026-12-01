// The captured checks the lesson names (scripts/capture_patterns.py p30), and the practice sums.
import { Code, Rows } from "@/components/page/data-blocks";
import { capture, check, hhmm, KEYS, minutes, NAMES, output } from "./scenes";

const fmt = (n: number) => n.toLocaleString("en-US");
const yes = (v: boolean) => (v ? "yes" : "no");

export const Command = () => <Code>{output("B")}</Code>;

export const LagByCheck = () => (
  <Rows
    caption="Lag at each check, per partition"
    // The 08:22 and 09:12 checks have tables of their own further down.
    rows={KEYS.filter((key) => key !== "D" && key !== "F").map((key) => {
      const c = check(key);
      return {
        step: NAMES[key],
        time: hhmm(c.at),
        "lag p0, p1": c.partitions.map((p) => p.lag).join(", "),
        group: `${c.group_state}, ${c.members}`,
        rows: String(c.rows),
      };
    })}
  />
);

export const Waiting = () => (
  <Rows
    caption="Check at 09:12"
    rows={check("F").partitions.map((p) => ({
      partition: `p${p.partition}`,
      lag: String(p.lag),
      "first unread record": hhmm(p.oldest_unread_at!),
      "has waited": minutes(p.oldest_unread_age_s!),
      [`behind (over ${minutes(capture.limits_s.behind)})`]: yes(p.behind),
    }))}
  />
);

export function Stations() {
  const d = check("D");
  return (
    <>
      <Rows
        caption="Each expected station at 08:22"
        rows={d.stations.map((s) => ({
          station: s.station_id,
          "newest event": s.newest_event_at ? hhmm(s.newest_event_at) : "no row",
          age: s.age_s === null ? "no event in table" : minutes(s.age_s),
          [`silent (over ${minutes(capture.limits_s.silent)})`]: yes(s.silent),
        }))}
      />
      <p>At the same moment the whole table is {minutes(d.table_age_s)} old, so a single table-wide check passes.</p>
    </>
  );
}

export const StationSql = () => <Code>{capture.sql["steps.sql"].split("-- step: station_freshness")[1].split("-- step:")[0].trim()}</Code>;

const day = (iso: string) => `${Number(iso.slice(8, 10))} November`;

export function Deadlines() {
  const { from_expected_days: days, from_publications: published } = capture.deadline;
  return (
    <>
      <Rows
        caption="Each result is due at 07:00 the next morning"
        rows={days.map((d) => ({
          "result for": day(d.day),
          "looked at": hhmm(d.checked_at),
          published: d.published_at ? hhmm(d.published_at) : "none",
          state: d.state,
        }))}
      />
      <p>
        A query that starts from the publications table instead returns only {published.map((d) => Number(d.slice(8, 10))).join(" and ")} November. The days with nothing published have no row to look at.
      </p>
    </>
  );
}

export const Estimate = () => {
  const { records_left_after_stop: left, seconds_to_clear: seconds, minutes_until_alarm: alarm } = capture.estimate;
  return (
    <ul>
      <li>Estimated, assuming 200 records a second produced and 500 consumed: a 10 minute stop leaves {fmt(left)} records, cleared {seconds} seconds after the restart.</li>
      <li>Estimated, assuming a 5 minute limit checked every minute: the alarm can fire about {alarm} minutes after the flow stopped, plus the time to deliver it.</li>
    </ul>
  );
};

// Practice: the inputs the question states (content/claims/p30.md). The answers below are worked from them.
const NOW = "08:00:00";
const PARTITIONS = [
  { partition: "p0", committed: 500, end: 500, oldest: null, stations: "S2, S4" },
  { partition: "p1", committed: 410, end: 1410, oldest: "07:59:30", stations: "S1" },
  { partition: "p2", committed: 90, end: 92, oldest: "07:40:00", stations: "S3" },
];
const NEWEST: [string, string | null][] = [["S1", "07:59:20"], ["S2", "07:50:00"], ["S3", "07:39:00"], ["S4", null]];

const secondsOf = (clock: string) => clock.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
const age = (clock: string) => secondsOf(NOW) - secondsOf(clock);
const spell = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min`);

export const PracticeRows = () => (
  <>
    <Rows
      caption={`Partitions at ${NOW}`}
      rows={PARTITIONS.map((p) => ({
        partition: p.partition,
        committed: fmt(p.committed),
        "log end": fmt(p.end),
        "oldest unread": p.oldest ?? "none",
        stations: p.stations,
      }))}
    />
    <Rows caption="Newest event in the table" rows={NEWEST.map(([station, at]) => ({ station, "newest event": at ?? "none" }))} />
  </>
);

export function PracticeAnswer({ only }: { only: "lag" | "stations" | "clear" }) {
  if (only === "lag") {
    return (
      <Rows
        caption="Lag and waiting time"
        rows={PARTITIONS.map((p) => ({
          partition: p.partition,
          lag: fmt(p.end - p.committed),
          "oldest has waited": p.oldest ? spell(age(p.oldest)) : "nothing waiting",
          behind: yes(p.oldest !== null && age(p.oldest) > capture.limits_s.behind),
        }))}
      />
    );
  }
  if (only === "stations") {
    return (
      <Rows
        caption="Stations by the table check"
        rows={NEWEST.map(([station, at]) => ({
          station,
          "newest event age": at ? spell(age(at)) : "no event in table",
          silent: yes(at === null || age(at) > capture.limits_s.silent),
        }))}
      />
    );
  }
  const lag = PARTITIONS[1].end - PARTITIONS[1].committed;
  return (
    <p>
      At 70 processed against 50 sent: {fmt(lag)} / (70 - 50) = {lag / (70 - 50)} seconds. At 40 it never clears: the lag grows by {50 - 40} records a second.
    </p>
  );
}
