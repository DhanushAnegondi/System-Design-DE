// The incident in order: symptom, hold, look, cause, repair, proof (content/claims/i3.md, PQ-10).
// The readings at 17:20 are hand-set. The arithmetic and the compare and switch results are read from
// data/slow-pipeline-incident (a DuckDB run on a hand-set seed); the Flink behaviour is from the docs, drawn not run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/quality/slow-pipeline.json";
import type { Trace } from "@/player/types";

export const { sql, arithmetic, compare, switch: switched, rows: counts, which_key_17_00_to_17_05: hot, which_key_16_55_to_17_00: even } = capture;

export const fmt = (n: number) => n.toLocaleString("en-US");

/** What each of the other seven subtasks and the hot one take in, as the readings of the sheet give them. */
export const SUBTASKS = 8;
export const OTHER_IN = arithmetic.other_subtask_taking;
export const HOT_IN = arithmetic.read_rate - (SUBTASKS - 1) * OTHER_IN;
export const OTHER_BUSY = arithmetic.other_subtask_busy_ms;
export const HOT_BUSY = 1000;
export const BACKLOG = arithmetic.backlog_at_17_20;
export const SPLIT = arithmetic.split_key;

export const BOXES = [
  { id: "readings", title: "Count step at 17:20, per subtask" },
  { id: "cause", title: "Cause, by ranked reading" },
  { id: "jobs", title: "The two jobs" },
  { id: "map", title: "Live map" },
  { id: "proof", title: "Proof at the switch" },
] as const;
export type Box = (typeof BOXES)[number]["id"];

export type Frame = {
  rows: Record<Box, readonly (readonly [string, string])[]>;
  focus: readonly Box[];
};

const none = "-";
const blank: Frame["rows"] = {
  readings: [["subtask 4 busy", none], ["subtask 4 in", none], ["seven others busy", none], ["seven others in", none], ["sink busy", none]],
  cause: [["hot key", none], ["input above capacity", none], ["slow sink", none], ["failing checkpoints", none]],
  jobs: [["old job", none], ["old job backlog at 17:20", none], ["new job", none], ["new table", none], ["new job current", none]],
  map: [["newest minute", none], ["banner", none], ["reads", none]],
  proof: [["compare rows", none], ["view rows", none], ["S7 at 17:00", none], ["old job", none]],
};
const rows = (change: Partial<Frame["rows"]>): Frame["rows"] => ({ ...blank, ...change });

const symptom = rows({
  jobs: [["old job", "running, only writer"], ["old job backlog at 17:20", fmt(BACKLOG)], ["new job", "not started"], ["new table", "none"], ["new job current", none]],
  map: [["newest minute", "17:09"], ["banner", "off"], ["reads", "view over live table"]],
});
const held: Frame["rows"] = { ...symptom, map: [["newest minute", "17:09"], ["banner", "provisional"], ["reads", "view over live table"]] };
const looked: Frame["rows"] = {
  ...held,
  readings: [
    ["subtask 4 busy", `${fmt(HOT_BUSY)} ms a second`],
    ["subtask 4 in", `${fmt(HOT_IN)} a second`],
    ["seven others busy", `${OTHER_BUSY} ms a second`],
    ["seven others in", `${OTHER_IN} a second each`],
    ["sink busy", "50 ms a second"],
  ],
};
const found: Frame["rows"] = { ...looked, cause: [["hot key", "found"], ["input above capacity", "ruled out"], ["slow sink", "ruled out"], ["failing checkpoints", "ruled out"]] };
const repaired: Frame["rows"] = {
  ...found,
  jobs: [["old job", "running, only writer"], ["old job backlog at 17:20", fmt(BACKLOG)], ["new job", "from 16:50, own state"], ["new table", "from 17:00"], ["new job current", `after ${fmt(SPLIT.catch_up_s)} s`]],
};
const proved: Frame["rows"] = {
  ...repaired,
  map: [["newest minute", "normal delay"], ["banner", "off"], ["reads", "old before 17:00, new from 17:00"]],
  proof: [
    ["compare rows", compare.correct.length === 0 ? "none" : String(compare.correct.length)],
    ["view rows", String(switched.view_rows_after)],
    ["S7 at 17:00", `${switched.s7_from_17_00["2026-11-27 17:00:00"]}, not the live ${switched.live_table_s7_at_17_00}`],
    ["old job", "stops after one more compare"],
  ],
};

/** What is on screen at each step; frame 0 is "nothing has happened yet". Each focus is the boxes that change. */
export const FRAMES: readonly Frame[] = [
  { rows: blank, focus: [] },
  { rows: symptom, focus: ["jobs", "map"] },
  { rows: held, focus: ["map"] },
  { rows: looked, focus: ["readings"] },
  { rows: found, focus: ["cause"] },
  { rows: repaired, focus: ["jobs"] },
  { rows: proved, focus: ["map", "proof"] },
];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Symptom", `At 17:20 the map shows 17:09 and the job is ${fmt(BACKLOG)} events behind.`],
  ["Hold", "Mark the map provisional and tell dispatch. Do not cancel or restart the old job."],
  ["Look", `One subtask is busy ${fmt(HOT_BUSY)} ms a second and takes ${HOT_IN}; the seven others take ${OTHER_IN}.`],
  ["Cause", "One station lands on one subtask: a hot key, not capacity, the sink or checkpoints."],
  ["Repair", `A new job from 16:50 reads ${fmt(SPLIT.backlog_from_16_50)} events and is current after ${fmt(SPLIT.catch_up_s)} seconds.`],
  ["Proof", "The compare returns no row, the view switches at 17:00 and the map is current."],
] as const;

const PHASES = [
  { id: "hold", label: "Hold" },
  { id: "find", label: "Find" },
  { id: "repair", label: "Repair" },
];
const phaseOf = (i: number) => PHASES[Math.floor(i / 2)].id;

const scene: Scene = {
  id: "slow-pipeline-incident",
  name: "Station S7, 17:00 to 17:20",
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
