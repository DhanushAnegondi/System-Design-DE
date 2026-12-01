// One fare step by step (content/claims/c2.md, "The stage"). An illustration of our rules: nothing is run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import type { Delivery } from "./rules";

/** Partition 0 of the log, and the deliveries the writer makes, in order. */
export const LOG = [40, 41] as const;
export const DELIVERIES: readonly Delivery[] = [["f7", 0, 40], ["f7", 0, 40], ["f7", 0, 41]];

/** `log` copies stored, `delivered` rows written, and what the writer last did. */
export type Moment = { title: string; caption: string; log: number; delivered: number; writer: string };

export const READY: Moment = { title: "", caption: "", log: 0, delivered: 0, writer: "waiting" };

export const MOMENTS: readonly Moment[] = [
  { title: "Reply lost", caption: "Fare f7 is stored, but the reply never arrives.", log: 1, delivered: 0, writer: "waiting" },
  { title: "Sent again", caption: "The service calls send again: a second copy.", log: 2, delivered: 0, writer: "waiting" },
  { title: "Charge stored", caption: "The writer charges 350 cents for offset 40.", log: 2, delivered: 1, writer: "stored offset 40" },
  { title: "Writer crashes", caption: "Its position was never committed.", log: 2, delivered: 1, writer: "crashed before committing" },
  { title: "Offset 40 again", caption: "Same offset twice: one record, read twice.", log: 2, delivered: 2, writer: "new owner reads offset 40" },
  { title: "Offset 41", caption: "New offset, same fare: written twice, one charge.", log: 2, delivered: 3, writer: "new owner reads offset 41" },
];

const scene: Scene = {
  id: "kafka-delivery-guarantees",
  name: "One fare, two kinds of duplicate",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...MOMENTS.map((m, i) => ({ id: `m${i}`, title: m.title, text: m.caption, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 3 ? "send" : i < 5 ? "read" : "again");
export const trace: Trace = {
  ...base,
  phases: [{ id: "send", label: "Send" }, { id: "read", label: "Read" }, { id: "again", label: "Again" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
