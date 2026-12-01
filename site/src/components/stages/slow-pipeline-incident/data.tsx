// The SQL, tables and failures of the page. Wording is content/claims/i3.md; the SQL results and the arithmetic are the
// DuckDB run's and the hand-checked sums of the capture; the readings at 17:20 are hand-set.
import { CodeCard, Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { Simulated } from "@/components/proto/readouts/simulated";
import { HOT_BUSY, HOT_IN, OTHER_BUSY, OTHER_IN, arithmetic, BACKLOG, compare, even, fmt, hot, sql } from "./scenes";

/** Assumed input from 17:00: one station at 800 a second, the rest at 1,600, and one subtask counts at most 500. */
const INPUT = 2400;
const CAPACITY = 500;

export const Blast = () => (
  <Rows
    stack={false}
    caption={`Estimated, assuming ${fmt(INPUT)} events a second from 17:00, one station at 800 and eight subtasks of ${CAPACITY} each`}
    rows={[
      { quantity: "Hot subtask must take", value: `${fmt(arithmetic.hot_subtask_load)} a second` },
      { quantity: "It can count", value: `${CAPACITY} a second` },
      { quantity: "Job reads", value: `${fmt(arithmetic.read_rate)} of ${fmt(INPUT)} a second` },
      { quantity: "Backlog grows by", value: `${fmt(arithmetic.backlog_growth_per_s)} a second` },
      { quantity: "Backlog at 17:20", value: `${fmt(BACKLOG)} events` },
    ]}
  />
);

export const FirstLook = () => (
  <>
    <Simulated />
    <Rows
      caption="Readings at 17:20, with the values of this incident"
      rows={[
        { where: "Kafka source", reading: "back pressured, high" },
        { where: "Count step", reading: `subtask 4 busy ${fmt(HOT_BUSY)} ms a second and taking ${HOT_IN} a second; the seven others busy ${OTHER_BUSY} and taking ${OTHER_IN}` },
        { where: "Sink, a task of its own", reading: "busy 50 ms a second" },
        { where: "Latest checkpoint", reading: "completed, 45 s end to end (usually 4 s); on subtask 4 the start delay is 40 s and the async duration 2 s" },
        { where: "Failed checkpoints, restarts", reading: "0 and 0" },
      ]}
    />
  </>
);

/** Events per station in a window, from the run: the share is the run's, the total is read back from it. */
const share = (rides: number, percent: number) => Math.round((100 * rides) / percent);
export const Which = () => (
  <Rows
    caption="Top stations by events, from the run on the sample"
    rows={[
      ...hot.map((r) => ({ window: "17:00 to 17:05", station: r.station_id, events: `${r.rides} of ${share(r.rides, r.percent)}`, percent: r.percent })),
      { window: "16:55 to 17:00", station: `${even[0].station_id}, tied with seven more`, events: `${even[0].rides} of ${share(even[0].rides, even[0].percent)}`, percent: even[0].percent },
    ]}
  />
);

export const Hypotheses = () => (
  <Rows
    caption="Four causes, ranked for this symptom, and the reading that separates each"
    rows={[
      { cause: "Hot key (our case)", reading: "one subtask of a step busy near 1,000 ms, peers low, most records in", "not it when": "its peers are equally busy" },
      { cause: "Input above capacity", reading: "every subtask of the step near 1,000 ms, records in about equal", "not it when": "one stands out, or the store's writes are slow (a chained sink)" },
      { cause: "Slow sink", reading: "sink task busy, count step back pressured (a chained sink: every count subtask busy); store writes slow", "not it when": "the sink task is idle and store latency normal" },
      { cause: "Failing checkpoints from storage", reading: "little back pressure, async duration long, failures and restarts rising", "not it when": "the start delay is the long part; with unaligned checkpoints a long async duration can be queued input too" },
    ]}
  />
);

export const Ways = () => (
  <Rows
    caption="Five ways out, and when each is right"
    rows={[
      { way: "Wait it out", "right when": "the burst ends soon and the map may be hours late", trap: "the backlog is still skewed" },
      { way: "Add parallelism", "right when": "all subtasks are equally busy", trap: "does little for one hot key; a restart needs a completed checkpoint or savepoint" },
      { way: "Split the hot key, new job beside the old", "right when": "one key dominates and the aggregate can be added up", trap: "needs the tested job, free capacity and a second table" },
      { way: "Fix the sink", "right when": "the sink task is busy", trap: "scaling the count step makes it worse" },
      { way: "Unaligned checkpoints", "right when": "checkpoints time out under back pressure and you need one to complete", trap: "changes nothing about the lag" },
    ]}
  />
);

const NONE = "no row";
const cell = (v: number | null) => (v === null ? "none" : String(v));
const minute = (t: string) => t.slice(11, 16);
const bad = [
  ["Resent event counted twice", compare.resent_event_counted_twice[0], "count one too high"],
  ["Late event dropped", compare.late_event_dropped[0], "count one too low"],
  ["Minute missing from the new table", compare.missing_station_minute[0], "got is empty"],
  ["Minute only in the new table", compare.extra_station_minute[0], "expected is empty"],
] as const;
export const Compare = () => (
  <Rows
    caption="What the compare returns on the sample, one case each"
    rows={[
      { case: "Correct new table", row: NONE, expected: "-", got: "-" },
      ...bad.map(([name, r, why]) => ({ case: `${name} (${why})`, row: `${r.station_id} at ${minute(r.window_start)}`, expected: cell(r.expected), got: cell(r.got) })),
    ]}
  />
);

const CAPTION = {
  which_key: "Which key: events per station in a window",
  compare: "The compare: differences per station and minute",
  switch: "The switch: one statement on the view",
} as const;
/** One of the SQL files the run executed, as written; CodeCard drops its comments. */
export const Sql = ({ of }: { of: keyof typeof CAPTION }) => (
  <CodeCard lang="sql" caption={CAPTION[of]}>
    {sql[of]}
  </CodeCard>
);

const BROKEN = [
  ["Someone cancels the job to unstick it, with retention off", "there is no checkpoint to resume from", "start the split job from a Kafka timestamp before the last good minute, into its own table, as in the repair, which needs no old checkpoint; turn retention on"],
  ["A restart loop after checkpoint expiries", "restarts rise and the newest completed checkpoint is old", "find why they expire, because the replay distance grows with each minute; use unaligned checkpoints or tolerate failures only with an alert"],
  ["Parallelism doubled, still behind", "one subtask is still at 1,000 ms a second", "split the key"],
  ["The split parts land on few subtasks", "the per-subtask records in are still uneven", "use more split numbers and measure again"],
  ["The new job writes the live table", "a minute readers use changes after it was shown", "stop it, compare the touched minutes with the raw copy and recompute the ones that differ, and keep one table per writer"],
  ["The lag chart says worse than it is", "committed lag climbs while the records processed hold", "read checkpoint completion instead"],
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
