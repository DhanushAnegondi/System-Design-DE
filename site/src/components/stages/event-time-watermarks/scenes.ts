// Eight ride events at station S7 in arrival order (content/claims/c4.md, "The stage"). Each caption holds for both
// settings of the stage's switch.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export const ARRIVALS = [1, 4, 6, 3, 8, 2, 13, 4].map((at, i) => ({ id: `e${i + 1}`, at }));

const STEPS = [
  ["First ride", "e1 happened at 08:01, so the watermark is 07:59."],
  ["Newer ride", "e2 moves the newest time to 08:04 and the watermark to 08:02."],
  ["Next window", "e3 belongs to 08:05; the watermark moves to 08:04."],
  ["Behind, still counted", "e4 is behind the watermark, but its window is still open."],
  ["First answer", "The watermark passes 08:05, so the first window answers 3."],
  ["The settings part", "e6 comes after its window answered: no lateness drops it, 5 minutes adds it."],
  ["Time moves on", "The watermark reaches 08:11, so the 08:05 window answers 2."],
  ["Too late", "e8 arrives after both settings have closed its window, so it is dropped."],
] as const;

const scene: Scene = {
  id: "event-time-watermarks",
  name: "Eight rides and one watermark",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `e${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 4 ? "open" : i < 5 ? "answer" : "late");
export const trace: Trace = {
  ...base,
  phases: [{ id: "open", label: "Window open" }, { id: "answer", label: "First answer" }, { id: "late", label: "Late events" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
