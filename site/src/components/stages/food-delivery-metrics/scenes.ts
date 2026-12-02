// The 18:00 hour of one evening, from the live figure to a final day (content/claims/g9.md, claims 11, 13, 14 and 17).
// A simulation of the sheet's arithmetic: every figure is hand-typed from it and nothing is run. The ready frame is "nothing yet".
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export const BOXES = [
  { id: "live", title: "Live figure, 18:00 to 19:00" },
  { id: "daily", title: "Daily figure for the hour" },
  { id: "state", title: "State of the day" },
] as const;
export type Box = (typeof BOXES)[number]["id"];

export type Frame = Record<Box, string>;

const blank: Frame = { live: "-", daily: "-", state: "-" };

// A value is at most 100 characters: three lines in a box at 390 px, with the box height fixed (stage.tsx).
const STEPS: readonly { title: string; caption: string; phase: string; frame: Frame }[] = [
  {
    title: "Window open",
    caption: "19:00. The hour ends and its window stays open for 5 minutes of allowed lateness.",
    phase: "live",
    frame: { live: "provisional: the 18:55 window is still open, so the hour's count can still change", daily: "not loaded: no build has run for this day", state: "live: only the stream job has a figure" },
  },
  {
    title: "Late event",
    caption: "19:08. A delivered event for 18:57 arrives late and goes to the quarantine topic.",
    phase: "live",
    frame: { live: "the window closed at 19:05: late events are counted in the quarantine topic, 58 in this hour", daily: "not loaded: no build has run for this day", state: "live: only the stream job has a figure" },
  },
  {
    title: "Live figure",
    caption: "19:10. Operations see 23,031 delivered orders for the hour, marked provisional.",
    phase: "live",
    frame: { live: "23,031 delivered orders, provisional", daily: "not loaded: no build has run for this day", state: "live: only the stream job has a figure" },
  },
  {
    title: "Build starts",
    caption: "Next day, 01:30. The feed is past 01:00, so the build reads one recorded position.",
    phase: "live",
    frame: { live: "23,031 delivered orders, provisional", daily: "building: reads the history tables at one recorded position, into a build copy", state: "live: only the stream job has a figure" },
  },
  {
    title: "Causes add up",
    caption: "Live minus daily is -9, and the causes -58, +12 and +37 add up to it.",
    phase: "live",
    frame: { live: "23,031 delivered orders, provisional", daily: "23,040 delivered in the build copy; the three causes explain the gap, nothing unexplained", state: "live: the copy passed and is not swapped yet" },
  },
  {
    title: "Closed",
    caption: "The swap commits and the day is closed, before 08:00 for finance.",
    phase: "closed",
    frame: { live: "replaced: the dashboard shows the daily figure for this day", daily: "23,040 delivered, version 1, closed", state: "closed: finance reads 23,040 through the view" },
  },
  {
    title: "Final",
    caption: "Seven days after the close the day is final. Month-end reports use final days.",
    phase: "final",
    frame: { live: "replaced: the dashboard shows the daily figure for this day", daily: "23,040 delivered, version 1, final", state: "final: a later change is a restated version, never an edit" },
  },
  {
    title: "Restated",
    caption: "A chargeback 20 days later makes a restated version with its reason. Version 1 is kept.",
    phase: "final",
    frame: { live: "replaced: the dashboard shows the daily figure for this day", daily: "version 2, restated, with its reason; version 1 is kept for reports that used it", state: "final: restated as a new version" },
  },
];

const ALL: readonly Frame[] = [blank, ...STEPS.map((s) => s.frame)];
/** What is on screen at each step; frame 0 is "nothing yet". The focus is the boxes whose text differs from the step before. */
export const FRAMES: readonly { frame: Frame; focus: readonly Box[] }[] = ALL.map((frame, i) => ({
  frame,
  focus: i === 0 ? [] : BOXES.map((b) => b.id).filter((id) => ALL[i - 1][id] !== frame[id]),
}));

export const CAPTIONS = STEPS.map((s) => s.caption);

const PHASES = [
  { id: "live", label: "Live" },
  { id: "closed", label: "Closed" },
  { id: "final", label: "Final" },
];

const scene: Scene = {
  id: "food-delivery-metrics",
  name: "One hour from live to final",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map((s, i) => ({ id: `s${i + 1}`, title: s.title, text: s.caption, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// The cast is safe: there are always three phases.
export const trace: Trace = {
  ...base,
  phases: PHASES as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: STEPS[i].phase })) as Trace["steps"],
};
