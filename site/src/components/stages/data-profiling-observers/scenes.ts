// Five batches for 8 March, judged one at a time. Every value comes from the PostgreSQL capture's profile rows:
// [rows, zone_missing, fare_missing, id_problems, other_day, fare_middle, usual_days, usual_rows, usual_fare, failed].
import capture from "@/generated/patterns/p29.json";
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export const BATCHES = ["d8-cents", "d8-zones", "d8-short", "d8-empty", "d8-good"] as const;
type Batch = (typeof BATCHES)[number];

export function profile(batch: Batch) {
  const { result, profile: p } = capture.day8[batch];
  const [rows, zones, noFare, ids, otherDay, middle, , usualRows, usualFare, failed] = p as [number, number, number, number, number, number | null, number, number, number, string[]];
  return { rows, zones, broken: noFare + ids + otherDay, middle, usualRows, usualFare, failed, result };
}

export const money = (value: number | null) => (value === null ? "none" : value.toFixed(2));
export const verdict = (batch: Batch) => {
  const { result, failed } = profile(batch);
  return result === "held" ? `held: ${failed.join(", ")}` : result;
};

const HISTORY = capture.history.rides;
export type Check = { name: string; value: string; allowed: string; mark: "" | "ok" | "fails" };
export type Moment = { batch: string; checks: Check[]; verdict: string; seen: number };

/** The limits, from the usual values stored with the batch's profile. */
function limits({ usualRows, usualFare }: ReturnType<typeof profile>) {
  const trim = (v: number) => Math.round(v * 100) / 100;
  return { rows: `${trim(usualRows * 0.7)} to ${trim(usualRows * 1.5)}`, fare: `${money(usualFare * 0.5)} to ${money(usualFare * 2)}` };
}

const mark = (failed: boolean) => (failed ? "fails" : "ok") as Check["mark"];

function judged(batch: Batch): Moment {
  const p = profile(batch);
  const allowed = limits(p);
  const has = (...rules: string[]) => rules.some((r) => p.failed.includes(r));
  // On an empty batch the zone and fare rules are skipped; the row rules judge it.
  const empty = p.rows === 0;
  return {
    batch,
    checks: [
      { name: "rows", value: `${p.rows}`, allowed: allowed.rows, mark: mark(has("rows", "no_rows")) },
      { name: "no zone", value: `${p.zones}`, allowed: empty ? "skipped" : `at most ${Math.floor(p.rows / 20)}`, mark: empty ? "" : mark(has("zones")) },
      { name: "middle fare", value: money(p.middle), allowed: empty ? "skipped" : allowed.fare, mark: empty ? "" : mark(has("fare")) },
      { name: "bad id, day, fare", value: `${p.broken}`, allowed: "none", mark: mark(has("ids", "other_day", "fare_missing")) },
    ],
    verdict: verdict(batch),
    seen: p.result === "published" ? HISTORY + p.rows : HISTORY,
  };
}

const first = limits(profile("d8-cents"));
export const START: Moment = {
  batch: "day 8: no batch yet",
  checks: [
    { name: "rows", value: "-", allowed: first.rows, mark: "" },
    { name: "no zone", value: "-", allowed: "at most 5%", mark: "" },
    { name: "middle fare", value: "-", allowed: first.fare, mark: "" },
    { name: "bad id, day, fare", value: "-", allowed: "none", mark: "" },
  ],
  verdict: "nothing to judge",
  seen: HISTORY,
};

const cents = profile("d8-cents");
const zones = profile("d8-zones");
const short = profile("d8-short");

export const STEPS = [
  {
    phase: "cents",
    title: "Fares arrive in cents",
    text: `Each ride has a fare, yet the middle one is ${money(cents.middle)} where ${money(cents.usualFare * 2)} is the most allowed: only the whole file shows it.`,
    moment: judged("d8-cents"),
  },
  {
    phase: "zones",
    title: "A quarter of the rides have no zone",
    text: `${zones.zones} of ${zones.rows} rides have no zone, so the batch is held although its fares look fine.`,
    moment: judged("d8-zones"),
  },
  {
    phase: "short",
    title: "Half the rides are missing",
    text: `Only ${short.rows} rides arrived where the usual is ${short.usualRows}, so half a day cannot pass as a whole one.`,
    moment: judged("d8-short"),
  },
  {
    phase: "empty",
    title: "The file is empty",
    text: "The row rules hold it; with no rows there is no zone share and no middle fare to judge.",
    moment: judged("d8-empty"),
  },
  {
    phase: "good",
    title: "A good batch goes through",
    text: "Every check passes, so one transaction publishes the day and readers can see the new rides.",
    moment: judged("d8-good"),
  },
] as const;

export const scene: Scene = {
  id: "data-profiling-observers",
  name: "Five batches for one day",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s) => ({ id: s.phase, title: s.title, text: s.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "cents", label: "Cents" },
    { id: "zones", label: "Zones" },
    { id: "short", label: "Short" },
    { id: "empty", label: "Empty" },
    { id: "good", label: "Good" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: STEPS[i].phase })) as typeof base.steps,
};
