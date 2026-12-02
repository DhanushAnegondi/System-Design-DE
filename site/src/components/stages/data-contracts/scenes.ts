// The sheet's five changes to the ride record (content/claims/d3.md, "The five changes"), one per step:
// what an old reader gets from new data, what a new reader gets from old data, and the decision.
// The ready frame is "no change chosen"; the last step shows all five decisions.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export type Decision = "accept" | "migrate" | "refuse";
type Change = { name: string; tag: string; what: string; old: string; fresh: string; decision: Decision; action: string; caption: string };

export const CHANGES: readonly Change[] = [
  {
    name: "Add promo_code",
    tag: "promo",
    what: "a new optional field, default empty",
    old: "ignores promo_code",
    fresh: "promo_code is empty, its default",
    decision: "accept",
    action: "accept",
    caption: "A new optional field with a default of empty. Both readers cope.",
  },
  {
    name: "Drop station_id",
    tag: "station",
    what: "the field leaves the record",
    old: "error, station_id has no default",
    fresh: "ignores the old station_id",
    decision: "refuse",
    action: "refuse",
    caption: "An old reader still asks for station_id and has no default for it.",
  },
  {
    name: "Widen fare_cents",
    tag: "int to long",
    what: "int becomes long",
    old: "no listed way to read long as int",
    fresh: "reads old int as long",
    decision: "migrate",
    action: "migrate, readers first",
    caption: "A new reader takes old int values as long. The reverse has no listed way.",
  },
  {
    name: "Add status refunded",
    tag: "refunded",
    what: "a third symbol in the enum",
    old: "its enum default, or an error without one",
    fresh: "reads completed and cancelled as before",
    decision: "migrate",
    action: "migrate, each consumer decides",
    caption: "An old reader meets a symbol it does not know. A default may hide it.",
  },
  {
    name: "fare_cents holds dollars",
    tag: "dollars",
    what: "same name, same type, new meaning",
    old: "reads fine, wrong by 100 times",
    fresh: "cannot tell old and new records apart",
    decision: "refuse",
    action: "refuse, add a new field",
    caption: "Same name and type, new meaning. Nothing fails, and every fare is wrong by 100 times.",
  },
];

type Frame = { change: string; what: string; old: string; fresh: string; decision: string; decided: readonly (Decision | null)[]; current: number };
const open: (Decision | null)[] = [null, null, null, null, null];

const counts = (all: readonly Decision[]) => (["accept", "migrate", "refuse"] as const).map((d) => `${all.filter((x) => x === d).length} ${d}`).join(", ");

/** What is on screen at each step: the change, what each reader gets, and the decisions made so far. */
export const FRAMES: readonly Frame[] = [
  { change: "No change chosen", what: "press next to pick the first", old: "waiting", fresh: "waiting", decision: "none", decided: open, current: -1 },
  ...CHANGES.map((c, i) => ({
    change: c.name,
    what: c.what,
    old: c.old,
    fresh: c.fresh,
    decision: c.action,
    decided: open.map((_, k) => (k <= i ? CHANGES[k].decision : null)),
    current: i,
  })),
  { change: "All five decided", what: "the walk is over", old: "copes with 1; fails or reads wrong on 2 to 5", fresh: "copes with 1 to 4; cannot tell 5's records apart", decision: counts(CHANGES.map((c) => c.decision)), decided: CHANGES.map((c) => c.decision), current: -1 },
];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ...CHANGES.map((c) => [c.name, c.caption] as const),
  ["Five decisions", "One change is accepted, two migrate, two are refused."] as const,
];

const scene: Scene = {
  id: "contracts",
  name: "Five changes to the ride record",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 3 ? "fields" : i < 5 ? "values" : "settled");
export const trace: Trace = {
  ...base,
  phases: [{ id: "fields", label: "Fields and types" }, { id: "values", label: "Values" }, { id: "settled", label: "Settled" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
