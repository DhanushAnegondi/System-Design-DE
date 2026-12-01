// Sam's records arriving one by one, then one leaving. An illustration of the rules in content/claims/g17.md.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export const MOMENTS = [
  { phase: "s1", label: "S1", title: "Shop record S1 arrives", text: "It matches no one, so it becomes customer C1." },
  { phase: "b9", label: "B9", title: "Billing record B9 arrives", text: "A work email nobody else has: customer C2." },
  { phase: "h3", label: "H3", title: "Support record H3 arrives", text: "Only a phone, held by nobody yet: customer C3." },
  { phase: "a7", label: "Merge", title:"App record A7 links them", text: "It has S1's email and H3's phone: all three are C1." },
  { phase: "delete", label: "Delete", title: "The app deletes A7", text: "The link goes: H3 is C3 again, on its own." },
];

export const scene: Scene = {
  id: "customer-360",
  name: "Sam's four records",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...MOMENTS.map((m) => ({ id: m.phase, title: m.title, text: m.text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// One phase for each step, so the phase list names what happens.
export const trace: Trace = {
  ...base,
  phases: MOMENTS.map((m) => ({ id: m.phase, label: m.label })) as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: MOMENTS[i].phase })) as Trace["steps"],
};
