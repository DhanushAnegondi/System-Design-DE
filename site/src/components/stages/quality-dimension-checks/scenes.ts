// One night's batch through the five checks, then an empty batch (content/claims/d1.md, "The stage").
// Every count and verdict is read from the DuckDB run in data/quality-dimension-checks.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/quality/dimensions.json";
import type { Trace } from "@/player/types";

export const { checks, edge, sql } = capture;
export const CHECKS = ["completeness", "uniqueness", "validity", "consistency", "freshness"] as const;
export type Check = (typeof CHECKS)[number];

export const QUESTION: Record<Check, string> = {
  completeness: "Is every listed ride stored?",
  uniqueness: "Is any ride stored twice?",
  validity: "Does every row follow the rules?",
  consistency: "Does every ride's station exist?",
  freshness: "How old is the newest ride at load?",
};

type Result = { check: string; failing: number | null; age_minutes: number | null; verdict: string };
type Cell = { count: string; verdict: string };
type Frame = { listed: number; stored: number; rows: Record<Check, Cell>; focus: readonly Check[]; note: string; day: string };

const empty = edge.cases.empty_batch;
const blank = Object.fromEntries(CHECKS.map((c) => [c, { count: "", verdict: "" }])) as Record<Check, Cell>;
const ids = (list: readonly string[]) => `${list[0]} to ${list[list.length - 1]}`;
const rows = checks.planted_rows;
const station = rows[rows.length - 1].station_id;
const clock = (iso: string) => iso.slice(11, 16);
const q = checks.queries;

/** The first `upto` checks of a run, as the stage shows them: what the query counted and the verdict. */
function ran(results: readonly Result[], upto: number): Record<Check, Cell> {
  const rows = { ...blank };
  for (const r of results.slice(0, upto)) {
    rows[r.check as Check] = { count: r.age_minutes === null ? String(r.failing) : `${r.age_minutes} min`, verdict: r.verdict };
  }
  return rows;
}

const raw = { completeness: empty.raw.completeness, uniqueness: empty.raw.uniqueness, validity: empty.raw.validity, consistency: empty.raw.consistency };
const emptyCounts = Object.fromEntries(
  CHECKS.map((c) => [c, { count: c === "freshness" ? "no rides" : String(raw[c]), verdict: "" }]),
) as Record<Check, Cell>;
const emptyJudged = Object.fromEntries(
  CHECKS.map((c) => [c, { count: emptyCounts[c].count, verdict: empty.results.find((r) => r.check === c)!.verdict }]),
) as Record<Check, Cell>;

const { listed, stored } = checks.batch;
const planted = (upto: number, focus: Check, note = "", day = "not judged"): Frame => ({ listed, stored, rows: ran(checks.results, upto), focus: [focus], note, day });
const missing = ids(checks.missing_ids);
const twice = ids(checks.planted_rows.slice(0, 6).map((r) => r.ride_id).filter((id, i, all) => all.indexOf(id) === i));

/** What is on screen at each step; frame 0 is "nothing checked yet". */
export const FRAMES: readonly Frame[] = [
  { listed: 0, stored: 0, rows: blank, focus: [], note: "", day: "not judged" },
  { listed, stored, rows: blank, focus: [], note: "", day: "not judged" },
  planted(1, "completeness", `missing ${missing}`),
  planted(2, "uniqueness", `stored twice ${twice}`),
  planted(3, "validity", `NOT (rule) alone counts ${q.validity.naive_not}`),
  planted(4, "consistency", `station ${station} is not listed`),
  planted(5, "freshness", `limit ${checks.limit_minutes} minutes`),
  { ...planted(5, "freshness", "", checks.day_state), focus: [] },
  { listed, stored: empty.stored, rows: emptyCounts, focus: [...CHECKS], note: "three counts read 0", day: "not judged" },
  { listed, stored: empty.stored, rows: emptyJudged, focus: [...CHECKS], note: "a count of 0 is not a pass", day: empty.day_state },
];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Manifest and load record", `${listed} rides are listed and ${stored} rows are stored. The totals match.`],
  [`Completeness finds ${q.completeness.failing} missing`, `The totals match, yet ${missing} are listed and not stored.`],
  [`Uniqueness finds ${q.uniqueness.failing} repeats`, `${twice} are each stored twice. Those ${q.uniqueness.failing} extra rows hid the ${q.completeness.failing} missing.`],
  [`Validity finds ${q.validity.failing}`, `${rows.filter((r) => r.fare_cents === null).length} fares are empty and ${rows.filter((r) => r.fare_cents !== null && r.fare_cents < 0).length} are negative. NOT (rule) counts only the ${q.validity.naive_not}.`],
  [`Consistency finds ${q.consistency.failing}`, `${q.consistency.failing} rides name station ${station}, which is not in the station list.`],
  ["Freshness passes", `The newest ride ended ${clock(checks.newest_ended_at)} and the load ran ${clock(checks.loaded_at)}: ${q.freshness.age_minutes} minutes, under ${checks.limit_minutes}.`],
  ["Verdict for the day", "Four checks fail, so the day is not publishable, whatever freshness says."],
  ["An empty batch arrives", `The manifest lists ${listed} rides and no rows are stored. Three counts read 0.`],
  ["Zero is not a pass", `Completeness fails with ${empty.raw.completeness}. The other four are not evaluated.`],
] as const;

const scene: Scene = {
  id: "quality-dimension-checks",
  name: "Five checks on one night's batch",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 7 ? "batch" : "empty");
export const trace: Trace = {
  ...base,
  phases: [{ id: "batch", label: "One night's batch" }, { id: "empty", label: "An empty batch" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};

