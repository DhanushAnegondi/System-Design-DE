// Four moments in one sensor's hour. An illustration of the rules in content/claims/g16.md; nothing is run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { ILLUSTRATION, type Reading } from "./rules";

const [one, two, again, late] = ILLUSTRATION;

/** What has arrived after each step, 0 being before the first. */
export const ARRIVED: Reading[][] = [[], [one, two], [one, two, again], [one, two, again], [one, two, again, late]];

export const MOMENTS = [
  { phase: "arrive", label: "Arrive", title: "Two readings arrive", text: "Both count. The hour is built from them." },
  { phase: "resend", label: "Resend", title: "Reading 2 arrives again", text: "Same sensor, boot and sequence number, so it counts once." },
  { phase: "gap", label: "Gap", title: "Reading 3 never arrives", text: "The hour shows 2 of 360. Nothing is filled in for the gap." },
  { phase: "late", label: "Late", title: "Reading 4 arrives an hour late", text: "The hour is rebuilt from raw: three readings now, average -17.0." },
];

export const scene: Scene = {
  id: "iot-telemetry",
  name: "One sensor, one hour",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...MOMENTS.map((m) => ({ id: m.phase, title: m.title, text: m.text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// One phase for each step, so the phase list names what goes wrong. There are always four, hence the cast.
export const trace: Trace = {
  ...base,
  phases: MOMENTS.map((m) => ({ id: m.phase, label: m.label })) as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: MOMENTS[i].phase })) as Trace["steps"],
};
