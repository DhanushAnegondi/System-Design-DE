// The lesson's tables and code cards (content/claims/a8.md). The SQL cards print the statements the ClickHouse
// run executed and the Python card prints the index rule that run was checked against, so nothing is retyped.
import { CodeCard, Rows } from "@/components/page/data-blocks";
import code from "@/generated/patterns/a8-code.json";
import { capture, n, read, type QueryName } from "./scenes";

const SQL: Record<string, string> = capture.sql;

const CAPTIONS: Record<string, string> = {
  schema: "ClickHouse 26.11: the raw table, sorted by station, then time",
  rollup: "The hourly rollup and the view that fills it on every insert",
  projection: "A second copy inside the table, sorted by rider",
  status: "The latest status per ride, sorted by station: one insert of starts, one of ends",
  small_inserts: "A table that refuses its 21st part",
};

export function Card({ step }: { step: string }) {
  if (!SQL[step] || !CAPTIONS[step]) throw new Error(`<Card step="${step}">: no card of that name`);
  return (
    <CodeCard lang="sql" caption={CAPTIONS[step]}>
      {SQL[step]}
    </CodeCard>
  );
}

export function IndexCode() {
  return (
    <CodeCard lang="python" caption="The rule for which granules a filter cannot skip">
      {code.code}
    </CodeCard>
  );
}

const FILTERS: [QueryName, string][] = [
  ["station_hour", "station 12, Thu 17:00 to 18:00"],
  ["station_week", "station 12, all week"],
  ["hour_all", "every station, Thu 17:00 to 18:00"],
  ["rider", "rider 4242, all week"],
];

export function Reads() {
  const cell = (state: "before" | "after", q: QueryName) => {
    const r = read(state, q);
    return `${r.granules} of ${r.allGranules}, ${n(r.rows)} rows`;
  };
  return (
    <Rows
      caption="Granules read and rows read, before and after the merge"
      rows={FILTERS.map(([q, label]) => ({
        Filter: label,
        "8 parts": cell("before", q),
        "1 merged part": cell("after", q),
      }))}
    />
  );
}

const roll = capture.rollup;
const [minuteKeys, hourKeys, dayKeys] = roll.keys;
const rides = capture.data.rides;
/** Rides per stored row, one decimal. */
export const perRow = (rows: number) => (rides / rows).toFixed(1);

export function Grains() {
  const row = (grain: string, rows: number) => ({ "Rolled up by": grain, Rows: n(rows), "Rides per row": perRow(rows) });
  return (
    <Rows
      caption="The same week rolled up at three grains"
      rows={[
        { "Rolled up by": "nothing: raw rides", Rows: n(rides), "Rides per row": "1.0" },
        row("station and minute", minuteKeys),
        row("station and hour", hourKeys),
        row("station and day", dayKeys),
      ]}
    />
  );
}

const fixes = capture.fixes;
export function Inserts() {
  return (
    <Rows
      caption="Thirty one-row inserts, sent four ways"
      rows={[
        { "How they were sent": "one after another, async on (the default)", "Parts written": n(fixes.ride_events_serial) },
        { "How they were sent": "all 30 rows in one INSERT", "Parts written": n(fixes.ride_events_batched) },
        { "How they were sent": "30 at once, async on, one 3-second buffer", "Parts written": n(fixes.ride_events_async) },
        { "How they were sent": "30 at once, async off", "Parts written": n(fixes.ride_events_sync) },
      ]}
    />
  );
}

export function Engines() {
  const row = (engine: string, fresh: string, pre: string, change: string) => ({ Engine: engine, "New events": fresh, "Pre-aggregation": pre, "Changing a row": change });
  return (
    <Rows
      caption="Three engines, the same jobs"
      rows={[
        row("ClickHouse 26.11", "readable once its insert writes a part", "a view into AggregatingMergeTree", "ReplacingMergeTree, after a merge or with FINAL"),
        row("Druid 39", "served by the Kafka task while built, then by a read-only Historical", "rollup at ingestion; single events are gone", "overwrite whole time ranges"),
        row("Pinot 1.6", "real-time segments from the stream; offline ones for older times", "ingestion aggregation, or a star-tree index beside raw rows", "upsert tables, which take no star-tree"),
      ]}
    />
  );
}

// Sizing from stated assumptions: 24,000 stations and 2 million rides a day, the run's 83 rides per station a day
// at 40 times the stations, 400 days kept, the run's bytes per row, 8,192 rows a granule.
export const [STATIONS, RIDES_DAY, DAYS_KEPT, GRANULE] = [24_000, 2_000_000, 400, 8_192];
const rawBytes = capture.after.parts[0][5] as number;
export const BYTES_PER_RIDE = rawBytes / rides;
/** The rider projection's bytes a ride (system.projection_parts), stored beside the raw rows on each replica. */
export const PROJECTION_BYTES_PER_RIDE = (capture.projection.parts[2] as number) / rides;
export const BYTES_PER_ROLLUP_ROW = roll.bytes_after / roll.rows_after;
export const PER_SECOND = RIDES_DAY / 86_400;
/** Hours of the run's day profile: the 17:00 hour holds 10 of these weights. */
const HOURLY = [1, 0.5, 0.3, 0.3, 0.5, 1.5, 4, 8, 10, 6, 4, 4, 5, 5, 4, 5, 7, 10, 9, 6, 4, 3, 2, 1.5];
export const PEAK_PER_SECOND = (RIDES_DAY * 10) / HOURLY.reduce((a, b) => a + b, 0) / 3_600;
const gb = (bytes: number) => `${(bytes / 1e9).toFixed(1)} GB`;

/** Our insert interval: fresh within about 5 seconds, far under one insert a second. */
export const INSERT_EVERY = 5;
/** A key in memory: station_id (UInt16, 2 bytes) only. At 24,000 stations the station changes at almost every mark,
 * past the 0.9 share, so event_time (4 bytes) is not loaded (the run's merged part, at 600 stations, already drops it). */
export const KEY_BYTES = 2;

export function Sizing() {
  const kept = RIDES_DAY * DAYS_KEPT;
  // Partitioned by day: each day merges into its own part, which ends in a part-filled granule.
  const granules = Math.ceil(RIDES_DAY / GRANULE) * DAYS_KEPT;
  const rollupRows = kept / Number(perRow(hourKeys));
  const row = (what: string, value: string) => ({ "": what, Estimate: value });
  return (
    <Rows
      caption="Size estimate per replica: 2 million rides a day, kept 400 days"
      rows={[
        row("Rides a second", `${PER_SECOND.toFixed(0)} on average, ${PEAK_PER_SECOND.toFixed(0)} in the 17:00 peak`),
        row(`One insert every ${INSERT_EVERY} seconds`, `${(PER_SECOND * INSERT_EVERY).toFixed(0)} rows on average, ${(PEAK_PER_SECOND * INSERT_EVERY).toFixed(0)} at the peak; ${n(86_400 / INSERT_EVERY)} inserts a day`),
        row("Raw table", `${n(kept)} rows, ${gb(kept * BYTES_PER_RIDE)} and ${gb(kept * PROJECTION_BYTES_PER_RIDE)} for the rider projection, ${n(granules)} granules; index keys ${((granules * KEY_BYTES) / 1e6).toFixed(1)} MB`),
        row("Hourly rollup with riders", `${n(Math.round(rollupRows))} rows, ${gb(rollupRows * BYTES_PER_ROLLUP_ROW)}`),
      ]}
    />
  );
}

export function Stores() {
  const row = (store: string, when: string, cost: string) => ({ Store: store, "Pick it when": when, "What you pay": cost });
  return (
    <Rows
      caption="Which serving store, for our stated targets"
      rows={[
        row("Key-value store (DynamoDB)", "Every chart is a lookup by a key known in advance", "A precomputed item per question; a new slice needs a new job"),
        row("Real-time OLAP engine", "Hundreds of users a second filter fresh events in ways nobody lists in advance", "Batched inserts, a fitting sort key, merges to watch, a cluster to run"),
        row("Cloud warehouse", "Tens of analysts; interactive warehouses for short queries", "Queues past its concurrency level, 8 by default, or adds clusters"),
        row("Lake and a query engine (Trino)", "A few people explore months of history", "Fresh as the last commit; each query reads object storage"),
      ]}
    />
  );
}
