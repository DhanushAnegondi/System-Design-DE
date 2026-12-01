// Order O-42 on one partition (content/claims/g6.md, "The stage"). Each caption holds with the token kept or lost.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

const STEPS = [
  { phase: "load", title: "First load", text: "Offset 70 loads ev1: order O-42 created, version 1." },
  { phase: "load", title: "First merge", text: "The merge task writes the order at version 1." },
  { phase: "load", title: "Paid", text: "Offset 71 loads ev2: the order is paid, version 2." },
  { phase: "retry", title: "Restart", text: "The connector restarts and looks for the channel's token to choose where to resume." },
  { phase: "retry", title: "Relay resends", text: "Offset 72 is ev1 again: the relay published it twice." },
  { phase: "retry", title: "Old event loses", text: "The merge takes version 2; the old ev1 cannot replace it." },
  { phase: "replay", title: "Refund", text: "Offset 73 loads ev3: a refund, version 3." },
  { phase: "replay", title: "Newest wins", text: "The merge writes version 3, and revenue falls to 0." },
  { phase: "replay", title: "Replay all", text: "A replay from offset 70 adds copies; the order stays." },
];

const PHASES = [
  { id: "load", label: "Load and merge" },
  { id: "retry", label: "Restart and resend" },
  { id: "replay", label: "Refund and replay" },
];

const scene: Scene = {
  id: "exactly-once-kafka-to-warehouse",
  name: "Order O-42",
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
