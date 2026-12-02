// The same four rides under three joins (content/claims/c6.md, "The stage"). An illustration of our rules.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import type { Mode } from "./rules";

export type Moment = { mode: Mode; title: string; caption: string; keeps: string };

export const MOMENTS: readonly Moment[] = [
  { mode: "window", title: "Window join: r2 is missed", caption: "Ride and payment must share a 10 minute slot, and r2's fall in two.", keeps: "Waits to the end of the slot, then clears it." },
  { mode: "interval", title: "Interval join: r2 is found", caption: "A payment counts up to 10 minutes after the ride, so r2 now matches.", keeps: "Can clear a row once it is too old to match." },
  { mode: "regular", title: "Regular join: r3 matches too", caption: "With no time rule, even the payment 13 minutes later matches.", keeps: "Keeps every row of both sides, for ever." },
  { mode: "regular", title: "r4 is still missing", caption: "No join writes a row for r4, so a nightly check decides if it is unpaid.", keeps: "Keeps every row of both sides, for ever." },
];

const scene: Scene = {
  id: "windows-and-stream-joins",
  name: "Four rides, three joins",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...MOMENTS.map((m, i) => ({ id: `m${i}`, title: m.title, text: m.caption, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
export const trace: Trace = {
  ...base,
  phases: [{ id: "window", label: "Window" }, { id: "interval", label: "Interval" }, { id: "regular", label: "Regular" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: MOMENTS[i].mode })) as Trace["steps"],
};
