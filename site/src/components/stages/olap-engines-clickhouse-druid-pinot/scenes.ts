// A week of ride starts in one ClickHouse table: eight inserts make eight sorted parts, the sparse index picks the
// granules a filter needs, one merge changes which reads are cheap, then a rollup, a replacing table and the part
// limit. Every value comes from the run in @/generated/patterns/a8.json (content/claims/a8.md).
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/a8.json";

export { capture };

export const n = (value: number) => value.toLocaleString("en-US");

type Mark = [station: number, time: number, rows: number];
type PartRow = [name: string, rows: number, marks: number, min: string, max: string, bytes: number];
type Query = { explain: Record<string, number[]>; result: number[][] };
type State = { parts: PartRow[]; marks: Record<string, Mark[]>; kept: Record<string, boolean>; queries: Record<string, Query> };

export const before = capture.before as unknown as State;
export const after = capture.after as unknown as State;
export const QUERIES = ["station_hour", "station_week", "hour_all", "rider"] as const;
export type QueryName = (typeof QUERIES)[number];

/** What one query kept and read: parts after the min-max index, granules after the primary key. */
export function read(state: "before" | "after", query: QueryName) {
  const q = (state === "before" ? before : after).queries[query];
  const [parts, allParts, , allGranules] = q.explain["Min-Max"];
  const [, , granules, inParts] = q.explain.PrimaryKey;
  const rows = (capture.reads as Record<string, number[]>)[`${state}-${query}`][0];
  return { parts, allParts, granules, inParts, allGranules, rows, answer: q.result[0][0] };
}

/** The part's granule sizes, from its marks (the last mark holds the last row and no rows). */
export const granuleRows = (marks: Mark[]) => marks.slice(0, -1).map((m) => m[2]);
/** Station changes over the marks, as the in-memory index counts them, and the share of all marks. */
export function changes(marks: Mark[]) {
  const count = marks.slice(1).filter((m, i) => m[0] !== marks[i][0]).length;
  return { count, marks: marks.length, share: count / marks.length };
}
export const RATIO = Number(capture.engine.merge_tree.primary_key_ratio_of_unique_prefix_values_to_skip_suffix_columns);

/** "Thu 17:00" from a "2026-12-10 17:00:00" string, in UTC. */
export function when(text: string) {
  const d = new Date(`${text.replace(" ", "T")}Z`);
  const day = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  return `${day} ${text.slice(11, 16)}`;
}

/** Granules of each part a query keeps, by matching EXPLAIN's count against the part's marks. */
function litGranules(state: "before" | "after", query: QueryName): Record<string, number[]> {
  const s = state === "before" ? before : after;
  const h0 = Date.UTC(2026, 11, 10, 17) / 1000;
  const h1 = h0 + 3599;
  const station = query.startsWith("station") ? 12 : null;
  const hour = query.endsWith("hour") || query === "hour_all";
  const out: Record<string, number[]> = {};
  for (const [name, , , min, max] of s.parts) {
    const t0 = Date.parse(`${min.replace(" ", "T")}Z`) / 1000;
    const t1 = Date.parse(`${max.replace(" ", "T")}Z`) / 1000;
    if (hour && (t1 < h0 || t0 > h1)) continue; // the part's min-max on event_time
    const marks = s.marks[name];
    const timeKnown = s.kept[name];
    out[name] = marks.slice(0, -1).flatMap((low, i) => {
      const high = marks[i + 1];
      if (station === null) {
        if (!hour || !timeKnown) return [i];
        const sameStation = low[0] === high[0];
        return !sameStation || (low[1] <= h1 && high[1] >= h0) ? [i] : [];
      }
      const inRange = low[0] <= station && station <= high[0];
      if (!inRange) return [];
      if (!hour || !timeKnown) return [i];
      const first = low[0] === station && low[1] <= h1;
      const last = high[0] === station && high[1] >= h0;
      const between = low[0] < station && station < high[0];
      return first || last || between ? [i] : [];
    });
  }
  return out;
}

export type PartView = { name: string; cells: number[]; lit: number[]; dim: boolean };
export type Chip = { label: string; lit: boolean; refused?: boolean };
export type Moment = {
  head: string;
  /** Rows of parts drawn as granule cells, or a grid of whole parts. */
  parts?: PartView[];
  chips?: Chip[];
  lines: string[];
};

/** "4 × 8,192, then 10,982": equal granules counted, the odd last one named. */
function sizes(cells: number[]) {
  const last = cells[cells.length - 1];
  const head = cells.slice(0, -1);
  return head.every((c) => c === head[0]) ? `${head.length} × ${n(head[0])}, then ${n(last)}` : cells.map(n).join(", ");
}

const short = (name: string) => name.replace(/^202612_/, "");
function view(state: "before" | "after", query: QueryName | null, upTo?: number): PartView[] {
  const s = state === "before" ? before : after;
  const lit = query ? litGranules(state, query) : {};
  return s.parts.slice(0, upTo).map(([name]) => ({
    name: short(name),
    cells: granuleRows(s.marks[name]),
    lit: lit[name] ?? [],
    dim: query !== null && !(name in lit),
  }));
}

const [first] = before.parts;
const merged = after.parts[0];
const r = (state: "before" | "after", q: QueryName) => read(state, q);
const sh = r("before", "station_hour");
const swB = r("before", "station_week");
const swA = r("after", "station_week");
const riderB = r("before", "rider");
const haB = r("before", "hour_all");
const haA = r("after", "hour_all");
const mergedMarks = after.marks[merged[0]];
const roll = capture.rollup;
const [splitA, splitB] = roll.split as [number, string, number, string][];
const status = capture.status;
const started = (rows: (string | number)[][]) => Number(rows.find((x) => x[0] === "started")![1]);
const ended = Number(status.plain.find((x) => x[0] === "ended")![1]);
const small = capture.small_inserts;

export const START: Moment = { head: `${n(capture.data.rides)} ride starts at ${capture.data.stations} stations, one week`, lines: ["Nothing inserted yet."] };

export const STEPS: { phase: string; title: string; text: string; moment: Moment }[] = [
  {
    phase: "insert",
    title: "One insert, one sorted part",
    text: `The first ${n(first[1])} rides become part ${first[0]}, sorted by station, then time: ${granuleRows(before.marks[first[0]]).length} granules, one index key each.`,
    moment: {
      head: `INSERT 1 → part ${first[0]}`,
      parts: view("before", null, 1),
      lines: [`${n(first[1])} rows: ${sizes(granuleRows(before.marks[first[0]]))}`, `first keys: stations ${before.marks[first[0]].slice(0, -1).map((m) => m[0]).join(", ")}`],
    },
  },
  {
    phase: "insert",
    title: "Eight inserts, eight parts",
    text: `Each insert writes its own sorted part: ${before.parts.length} parts, ${sh.allGranules} granules. Each part also keeps its lowest and highest event_time.`,
    moment: { head: `${before.parts.length} parts, ${sh.allGranules} granules`, parts: view("before", null), lines: before.parts.map(([name, , , min, max]) => `${short(name)}: ${when(min)} to ${when(max)}`).slice(0, 2).concat(["…"]) },
  },
  {
    phase: "read",
    title: "One station, one hour",
    text: `Station 12, Thu 17:00 to 18:00: ${sh.parts} part of ${sh.allParts} by time, then ${sh.granules} granule of ${sh.inParts} by key. It reads ${n(sh.rows)} rows to count ${sh.answer} rides.`,
    moment: { head: "station 12, Thu 17:00 to 18:00", parts: view("before", "station_hour"), lines: [`parts kept ${sh.parts} of ${sh.allParts}, granules ${sh.granules} of ${sh.allGranules}`, `${n(sh.rows)} rows read, ${sh.answer} rides`] },
  },
  {
    phase: "read",
    title: "One station, the whole week",
    text: `Station 12 has rows in every part, so one granule of each: ${swB.granules} of ${swB.allGranules}, ${n(swB.rows)} rows read for ${n(swB.answer)} rides.`,
    moment: { head: "station 12, all week", parts: view("before", "station_week"), lines: [`granules ${swB.granules} of ${swB.allGranules}`, `${n(swB.rows)} rows read, ${n(swB.answer)} rides`] },
  },
  {
    phase: "read",
    title: "A column outside the key",
    text: `rider_id is not in the sort key, so nothing is skipped: all ${riderB.allGranules} granules, ${n(riderB.rows)} rows, for ${riderB.answer} rides.`,
    moment: { head: "rider 4242, all week", parts: view("before", "rider"), lines: [`granules ${riderB.granules} of ${riderB.allGranules}`, `${n(riderB.rows)} rows read, ${riderB.answer} rides`] },
  },
  {
    phase: "merge",
    title: "One merge, one part",
    text: `One merge: ${merged[0]}, ${granuleRows(mergedMarks).length} granules. Station 12's week now sits in ${swA.granules} granule, ${n(swA.rows)} rows read.`,
    moment: { head: `merged: ${merged[0]}`, parts: view("after", "station_week"), lines: [`station 12, all week: granules ${swA.granules} of ${swA.allGranules}`, `${n(swA.rows)} rows read, was ${n(swB.rows)}`] },
  },
  {
    phase: "merge",
    title: "The same merge slows the hour",
    text: `Each small part held about a day, so the hour kept ${haB.parts} part of ${haB.allParts}. The merged part spans the week: ${n(haA.rows)} rows, not ${n(haB.rows)}.`,
    moment: { head: "every station, Thu 17:00 to 18:00", parts: view("after", "hour_all"), lines: [`parts kept by time: ${haA.parts} of ${haA.allParts}, was ${haB.parts} of ${haB.allParts}`, `${n(haA.rows)} rows read, was ${n(haB.rows)}`] },
  },
  {
    phase: "rollup",
    title: "The view writes partial rows",
    text: `Per insert, the view wrote rides_by_hour: station ${splitA[0]}, ${when(splitA[1])}, is ${splitA[2]} rides in one part, ${splitB[2]} in another. countMerge makes ${splitA[2] + splitB[2]}.`,
    moment: {
      head: `rides_by_hour: ${roll.parts.length} parts, ${n(roll.parts_before[1])} rows`,
      chips: roll.parts.map(([, rows], i) => ({ label: n(Number(rows)), lit: i < 2 })),
      lines: [`station ${splitA[0]}, ${when(splitA[1])}: ${splitA[2]} + ${splitB[2]} = ${splitA[2] + splitB[2]} rides`, `after the merge: ${n(roll.rows_after)} rows`],
    },
  },
  {
    phase: "replace",
    title: "Ended rides still look started",
    text: `ride_status keeps the latest row per ride, but only at merges: a plain read counts ${n(started(status.plain))} rides started, FINAL ${n(started(status.final))}.`,
    moment: {
      head: "ride_status, Thursday",
      chips: status.parts.map(([, rows], i) => ({ label: `${i ? "ended" : "started"} ${n(Number(rows))}`, lit: true })),
      lines: [`plain: ${n(started(status.plain))} started, ${n(ended)} ended`, `FINAL: ${n(started(status.final))} started`],
    },
  },
  {
    phase: "limit",
    title: "Too many parts",
    text: `One-row inserts in turn: ${small.accepted} parts, the last ${small.delayed} slowed, then insert ${small.accepted + 1} refused, Too many parts. Limits here: 10 and 20.`,
    moment: {
      head: "ride_events_small: one row per insert",
      chips: [...Array.from({ length: small.parts }, (_, i) => ({ label: `${i + 1}`, lit: i >= small.parts - small.delayed })), { label: "✕", lit: false, refused: true }],
      lines: [`${small.accepted} accepted, ${small.delayed} slowed, 1 refused`, "Code: 252 TOO_MANY_PARTS"],
    },
  },
];

export const scene: Scene = {
  id: "olap-engines-clickhouse-druid-pinot",
  name: "A week of rides in one ClickHouse table",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s, i) => ({ id: `${s.phase}-${i + 1}`, title: s.title, text: s.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "insert", label: "Insert" },
    { id: "read", label: "Read" },
    { id: "merge", label: "Merge" },
    { id: "rollup", label: "Rollup" },
    { id: "replace", label: "Replace" },
    { id: "limit", label: "Limit" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: STEPS[i].phase })) as typeof base.steps,
};
