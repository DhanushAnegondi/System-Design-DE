// The incident in order: symptom, hold, look, cause, repair, proof (content/claims/g3.md, PQ-10).
// The partition is hand-typed; the outcomes of the seven records are read from the DuckDB run in
// data/upstream-schema-change, and the hold is our protocol, drawn not run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/quality/schema-change.json";
import type { Trace } from "@/player/types";

export const { sql, stuck, repaired, partition } = capture;

/** The first stuck offset, the end offset when the repair finishes, and the offset before the stuck one. */
export const FIRST = stuck.committed_offset;
export const END = stuck.end_offset;
export const LAG = stuck.lag;

const countOf = (outcome: string) => repaired.outcomes.filter((o) => o.outcome === outcome).length;
export const OPEN_PARKED = repaired.parked.filter((p) => p.status === "open").length;

export const BOXES = [
  { id: "group", title: "Group warehouse-loader, partition 3" },
  { id: "hold", title: "Loader and retention" },
  { id: "record", title: "The records around the stuck offset" },
  { id: "cause", title: "Cause, by ranked check" },
  { id: "strip", title: `Offsets ${FIRST} to ${END - 1}` },
  { id: "proof", title: "Proof" },
] as const;
export type Box = (typeof BOXES)[number]["id"];

export type Frame = {
  rows: Record<Box, readonly (readonly [string, string])[]>;
  focus: readonly Box[];
};

const LABEL: Record<string, string> = {
  applied: "applied",
  parked: "parked: unreadable",
  repeat: "repeat: nothing written",
  conflict: "parked: conflict",
  superseded: "superseded: not written",
};
/** One row per run of neighbouring offsets with the same label, so the box stays within 5 rows (MI-1). */
const strip = (label: (outcome: string) => string) =>
  repaired.outcomes
    .reduce<{ offsets: number[]; text: string }[]>((runs, { offset, outcome }) => {
      const text = label(outcome);
      const last = runs.at(-1);
      if (last?.text === text) last.offsets.push(offset);
      else runs.push({ offsets: [offset], text });
      return runs;
    }, [])
    .map(({ offsets, text }) => [offsets.length > 1 ? `${offsets[0]} to ${offsets.at(-1)}` : String(offsets[0]), text] as const);

const none = "-";
const fare = (raw: string) => JSON.parse(raw) as { fare?: string; fare_cents?: number };
const stuckFare = fare(stuck.record).fare;
const before = fare(partition.find((p) => p.offset === FIRST - 1)!.raw).fare_cents;

const blank: Frame["rows"] = {
  group: [["committed", none], ["end", none], ["lag", none]],
  hold: [["loader", "running"], ["retention.ms", "unchanged"], ["hours from 08:00", "published"]],
  record: [["error", none], [`record at ${FIRST}`, none], [`record at ${FIRST - 1}`, none]],
  cause: [["unreadable record", none], ["sink slow or down", none], ["producer burst", none], ["empty fares written", none]],
  strip: strip(() => none),
  proof: [["seen offsets", none], ["end minus start", none], ["parked open", none]],
};
const rows = (change: Partial<Frame["rows"]>): Frame["rows"] => ({ ...blank, ...change });

const symptom = rows({ group: [["committed", String(FIRST)], ["end", String(END)], ["lag", String(LAG)]], strip: strip(() => "waiting") });
const held = { ...symptom, hold: [["loader", `stopped at ${FIRST}`], ["retention.ms", "raised"], ["hours from 08:00", "provisional"]] } as Frame["rows"];
const looked = { ...held, record: [["error", stuck.error], [`record at ${FIRST}`, `fare "${stuckFare}"`], [`record at ${FIRST - 1}`, `fare_cents ${before}`]] } as Frame["rows"];
const found = { ...looked, cause: [["unreadable record", "found"], ["sink slow or down", "ruled out"], ["producer burst", "ruled out"], ["empty fares written", "ruled out"]] } as Frame["rows"];
const repairedRows = {
  ...found,
  group: [["committed", String(END)], ["end", String(END)], ["lag", "0"]],
  hold: [["loader", "resumed, reads both shapes"], ["retention.ms", "raised"], ["hours from 08:00", "provisional"]],
  strip: strip((outcome) => LABEL[outcome]),
} as Frame["rows"];
const proved = {
  ...repairedRows,
  proof: [["seen offsets", String(repaired.proof.seen_from_stuck)], ["end minus start", String(repaired.proof.end_minus_start)], ["parked open", String(OPEN_PARKED)]],
} as Frame["rows"];

/** What is on screen at each step; frame 0 is "nothing has happened yet". Each focus is the boxes that change. */
export const FRAMES: readonly Frame[] = [
  { rows: blank, focus: [] },
  { rows: symptom, focus: ["group", "strip"] },
  { rows: held, focus: ["hold"] },
  { rows: looked, focus: ["record"] },
  { rows: found, focus: ["cause"] },
  { rows: repairedRows, focus: ["group", "hold", "strip"] },
  { rows: proved, focus: ["proof"] },
];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Symptom", `Lag rises from 08:00: the committed offset stays at ${FIRST} while the end is ${END}.`],
  ["Hold", "Stop the restart loop, keep the offset, raise retention, mark the hours provisional."],
  ["Look", `The log says missing field fare_cents at ${FIRST}: the record has fare "${stuckFare}".`],
  ["Cause", "One record the reader cannot read: the offset is frozen and the same error repeats."],
  ["Repair", `A reader for both shapes resumes: ${countOf("applied")} applied, ${countOf("repeat")} repeat, ${countOf("superseded")} superseded, ${countOf("parked") + countOf("conflict")} parked.`],
  ["Proof", `Seen offsets equal end minus start, ${repaired.proof.seen_from_stuck} and ${repaired.proof.end_minus_start}. ${OPEN_PARKED} parked records still need an owner.`],
] as const;

const PHASES = [
  { id: "hold", label: "Hold" },
  { id: "find", label: "Find" },
  { id: "repair", label: "Repair" },
];
const phaseOf = (i: number) => PHASES[Math.floor(i / 2)].id;

const scene: Scene = {
  id: "upstream-schema-change",
  name: `Ride r902, offset ${FIRST}`,
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// The cast is safe: there are always three phases.
export const trace: Trace = {
  ...base,
  phases: PHASES as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
