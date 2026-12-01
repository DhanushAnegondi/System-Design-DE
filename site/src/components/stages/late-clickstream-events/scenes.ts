// One page's views for hour 10:00 (content/claims/g5.md, "The stage"). Each caption holds for all three policies.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

const STEPS = [
  { phase: "live", title: "First view", text: "v1 happened at 10:10 and arrives at once." },
  { phase: "live", title: "Second view", text: "v2 happened at 10:59. The watermark moves to 10:58." },
  { phase: "live", title: "First answer", text: "v3 moves the watermark to 11:02, so hour 10:00 answers." },
  { phase: "late", title: "Six minutes late", text: "v4 happened at 10:58 but arrives at 11:04, after the first answer." },
  { phase: "late", title: "Time moves on", text: "v5 moves the watermark to 11:08. The live window is gone." },
  { phase: "close", title: "Close at 13:00", text: "13:00: under Repair, a close recounts hour 10:00 from stored views." },
  { phase: "close", title: "Hours late", text: "v6, viewed 10:30, arrives at 15:00, too late for the live window." },
  { phase: "close", title: "Next close", text: "Only a recount of stored views can add v6, so only Repair reaches 4." },
];

const PHASES = [
  { id: "live", label: "Live window" },
  { id: "late", label: "Late view" },
  { id: "close", label: "Close" },
];

const scene: Scene = {
  id: "late-clickstream-events",
  name: "Page /cart, hour 10:00",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map((s, i) => ({ id: `s${i + 1}`, title: s.title, text: s.text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// The cast is safe: there are always three phases.
export const trace: Trace = {
  ...base,
  phases: PHASES as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: STEPS[i].phase })) as Trace["steps"],
};
