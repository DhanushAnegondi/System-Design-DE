// The SQL, tables, failures and follow-ups of the page. Wording is content/claims/d5.md; numbers are the run's.
import { CodeCard, Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { ALARM_ONE_IN, FEEDS, falseAlarmsADay, runRowsAYear } from "./rules";
import { dateOf, dayLabel, edge, n, ROWS, runsOf, sql, stamp, week } from "./scenes";

type Name = keyof typeof sql;
const CAPTION: Record<Name, string> = {
  schema: "The two tables the queries read",
  arrival: "Arrival: starts from the expectation",
  volume: "Volume: the newest attempt against the same weekday of the 8 weeks before",
  newest_event: "Newest event: minutes from the newest ride to the end of the data day",
  naive_run_query: "The run table alone",
  fixed_floor: "Weaker baseline 1: a fixed floor of 500 rides",
  trailing_mean: "Weaker baseline 2: the average of the previous 7 days",
};

/** One of the SQL files the run executed, as written; CodeCard drops its comments. */
export const Sql = ({ of, fold }: { of: Name; fold?: string }) => {
  const card = <CodeCard lang="sql" caption={CAPTION[of]}>{sql[of]}</CodeCard>;
  return fold ? <Reveal label={fold}>{card}</Reveal> : card;
};

export const Tables = () => (
  <Reveal label="Show the tables">
    <Sql of="schema" />
  </Reveal>
);

const firstSuccess = (day: string) => runsOf(day).filter((r) => r.status === "success").map((r) => r.finished_at!).sort()[0];

/** Monday, Wednesday, Thursday and Friday: the four arrivals that differ. */
export const ArrivalDays = () => (
  <Rows
    caption="Arrival of four days, each due at 03:00 the next morning"
    stack={false}
    rows={[0, 2, 3, 4].map((i) => {
      const { data_day, arrival } = ROWS[i];
      const first = firstSuccess(data_day);
      return { "Day": dayLabel(data_day), "First success": first ? stamp(first) : "none", "Arrival": arrival };
    })}
  />
);
export const Naive = () => (
  <Reveal label="Show the query over runs alone">
    <Sql of="naive_run_query" />
    <p>It returns {week.naive_run_query.rows.length} days: {week.naive_run_query.rows.map((r) => dateOf(r.data_day)).join(", ")}. There is nothing for {dateOf(ROWS[2].data_day)}: not late, not 0, not there.</p>
  </Reveal>
);

export const EdgeCases = () => {
  const c = edge.cases;
  return (
    <Rows
      caption="What the checker does at the edges"
      rows={[
        { "If": "Judged before the due time, no run", "Then": `${c.before_due.judged.arrival}, volume empty` },
        { "If": "Only a running row for Wednesday", "Then": `${c.running_only.judged.arrival}: it does not count` },
        { "If": "Success for Wednesday at 06:00 on 29 Nov", "Then": `${c.missing_then_late.at_04_00.arrival} at 04:00, ${c.missing_then_late.at_07_00.arrival} at 07:00` },
        { "If": "No expectation row for 29 Nov", "Then": "an error that the day was not expected, never a pass" },
        { "If": "A success row with no row count", "Then": `refused by CHECK (${c.success_without_count.error})` },
      ]}
    />
  );
};

/** Tuesday to Saturday: rides, the usual for the weekday, the limit and the verdict. */
export const VolumeDays = () => (
  <Rows
    caption={`Volume of five days; usual is ${n(ROWS[1].usual)} on a weekday and ${n(ROWS[5].usual)} on Saturday`}
    stack={false}
    rows={ROWS.slice(1).map((d) => ({
      "Day": dayLabel(d.data_day),
      "Rides": d.rides === null ? "empty" : n(d.rides),
      "Limit": n(0.8 * d.usual),
      "Volume": d.volume ?? "empty",
    }))}
  />
);

export const Baselines = () => {
  const sat = ROWS[5];
  return (
    <Rows
      caption="Three baselines for Saturday's 400 rides"
      stack={false}
      rows={[
        { "Baseline": "Fixed floor", "Limit": "500", "Saturday": week.fixed_floor.rows.at(-1)!.flagged ? "flagged" : "ok" },
        { "Baseline": "7-day average", "Limit": String(limit_rides), "Saturday": week.trailing_mean.rows[0].flagged ? "flagged" : "ok" },
        { "Baseline": "Weekday median", "Limit": n(0.8 * sat.usual), "Saturday": sat.volume! },
      ]}
    />
  );
};

export const BaselineSql = () => (
  <Reveal label="Show the two weaker queries">
    <Sql of="fixed_floor" />
    <Sql of="trailing_mean" />
  </Reveal>
);

export const Newest = () => {
  const stale = edge.cases.stale_file;
  return (
    <Rows
      caption="Newest event of two loads"
      rows={[
        { "Load": "Thursday, normal", "Minutes behind": n(stale.normal_day.minutes_behind), "Newest event": stale.normal_day.newest },
        { "Load": "Saturday, old file", "Minutes behind": n(stale.judged.minutes_behind), "Newest event": stale.judged.newest },
      ]}
    />
  );
};

export const Methods = () => (
  <Rows
    caption="Four ways to set the limit"
    rows={[
      { "Method": "Fixed floor", "Right when": "The feed is steady and a count under one number is always wrong.", "Breaks when": "Weekdays differ: it flags a normal Saturday and passes a short Tuesday." },
      { "Method": "Average of the previous 7 days", "Right when": "Volume is flat across the week.", "Breaks when": "A weekend or one bad day sits in the window and moves the limit." },
      { "Method": "Same-weekday median", "Right when": "Volume follows a weekly pattern and a few bad days are expected.", "Breaks when": "A fault lasts for weeks, or the feed has fewer than 4 weekdays of history." },
      { "Method": "Managed detector", "Right when": "There are many feeds and nobody to tune each one.", "Breaks when": "Its history is too short, or you cannot see why it flagged a day." },
    ]}
  />
);

export const Lasting = () => (
  <Rows
    caption="Every Tuesday from 24 Nov loads 700"
    rows={edge.cases.lasting_drop.tuesdays.map((t) => ({
      "Day": dateOf(t.data_day),
      "Rides": n(t.rides),
      "Usual": n(t.usual),
      "Limit": n(t.limit),
      "Volume": t.volume,
    }))}
  />
);

export const Sizes = () => (
  <>
    <p>
      <strong>Estimate.</strong> Assume {FEEDS} feeds, and 1 check in {ALARM_ONE_IN} raises a false alarm.
    </p>
    <Rows
      caption="History kept and alarms raised"
      rows={[
        { "Feeds": `${FEEDS}, daily`, "Run rows a year": n(runRowsAYear(FEEDS, 1)), "Alarms a day": n(falseAlarmsADay(FEEDS, 1)) },
        { "Feeds": `${FEEDS}, hourly`, "Run rows a year": n(runRowsAYear(FEEDS, 24)), "Alarms a day": n(falseAlarmsADay(FEEDS, 24)) },
      ]}
    />
  </>
);

const BROKEN = [
  [
    "The load never starts and the checker runs after the load",
    "Nothing: with no run there is no check to fail. In Airflow a callback runs only when a worker's execution changes a state, so none fires for a load that never started.",
    "Schedule the checker on its own, from the expectations, and backfill the day.",
  ],
  [
    "No expectation row for a new feed or day",
    "The checker raises an error that the day was not expected. Compare the expectations with the feed list.",
    "Add the expectation and judge the day again.",
  ],
  [
    "Replayed old file",
    "The count is normal and the minutes behind are large.",
    "Fetch the right file as a new attempt, and tell whoever read the wrong rows.",
  ],
  [
    "Success with 0 rows",
    "Volume is short and the count is 0.",
    "Ask the source. If the day truly had no rides, a person records that. Never edit the count.",
  ],
  [
    "Holiday or launch changes volume",
    "Short or high on a day everyone can name.",
    "A person accepts the day and keeps a note. Do not widen the limits for every day.",
  ],
  [
    "Drop that lasts",
    "Alarms for four weeks, then silence: the fifth low Tuesday passes.",
    "Keep a fixed floor as a second guard, review accepted changes, and fix the source.",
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

const { mean, limit_rides } = week.trailing_mean.rows[0];
const ASKED = [
  ["How do you know a load is late?", "Join the expectation to the successful runs and judge at a stated time. A day with no successful run after its due time is missing.", "Alert when the job fails."],
  ["Why not alert below the 7-day average?", `Weekdays differ. On Saturday the average of ${mean} puts the limit at ${limit_rides} and flags a normal 400.`, "Use a bigger window."],
  ["Why a median?", "One bad day moves it little, so a short Tuesday does not hide the next one. A fault that lasts still moves it, as the fifth low Tuesday shows.", "Medians are more accurate."],
  ["The count is normal. Are we done?", "No. Check the newest event: a replayed file has a normal count and an old newest ride.", "Yes."],
  [`${FEEDS} feeds and constant alerts?`, `Do the arithmetic: 1 false alarm in ${ALARM_ONE_IN} gives ${falseAlarmsADay(FEEDS, 1)} a day for daily feeds and ${falseAlarmsADay(FEEDS, 24)} a day for hourly ones. Rank by who is hurt, fix the noisy feeds and group alerts by cause.`, "Raise every threshold."],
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
