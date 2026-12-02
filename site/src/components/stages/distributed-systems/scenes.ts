// One Kafka partition, replicas A, B and C, min.insync.replicas 2, under acks 1 and acks all.
// An illustration of the documented rules (content/claims/h1.md, "The small stage"); nothing is run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

type Role = "leader" | "follower" | "down";
export type Replica = readonly [name: "A" | "B" | "C", role: Role, records: readonly number[]];
export type Side = { replicas: readonly Replica[]; said: string; lost?: boolean };

const side = (a: Replica[1], aRecords: number[], b: Replica[1], bRecords: number[], c: Replica[1], cRecords: number[], said: string): Side => ({
  replicas: [["A", a, aRecords], ["B", b, bRecords], ["C", c, cRecords]],
  said,
});

const empty = side("leader", [], "follower", [], "follower", [], "Nothing written yet.");
const first = side("leader", [1], "follower", [1], "follower", [1], "Record 1: told done, and kept.");

/** Index 0 is before the first step. Each entry is [acks 1, acks all]. */
export const FRAMES: readonly (readonly [Side, Side])[] = [
  [empty, empty],
  [first, first],
  [
    { ...side("down", [], "leader", [1], "follower", [1], "Record 2: told done, then lost."), lost: true },
    side("down", [], "leader", [1, 2], "follower", [1, 2], "Record 2: no done yet, so the producer sent it again. Stored on B and C."),
  ],
  [
    side("down", [], "leader", [1, 3], "down", [], "Record 3: accepted by B. Consumers cannot read it yet."),
    side("down", [], "leader", [1, 2], "down", [], "Record 3: refused, not enough replicas."),
  ],
];

const MOMENTS = [
  { phase: "copy", label: "All copy", title: "All three copy record 1", text: "Under both settings the producer hears done and record 1 is kept." },
  { phase: "fail", label: "Leader fails", title: "A fails before B and C copy record 2", text: "acks 1 said done and lost record 2; acks all had not said done, so the producer sends it again." },
  { phase: "second", label: "Second fails", title: "C fails too", text: "With only B in sync, acks 1 accepts record 3 that consumers cannot read yet, and acks all refuses it." },
];

const scene: Scene = {
  id: "distributed-systems",
  name: "One partition, two acks settings",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...MOMENTS.map((m) => ({ id: m.phase, title: m.title, text: m.text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// One phase for each step, so the phase list names what happens. There are always three, hence the cast.
export const trace: Trace = {
  ...base,
  phases: MOMENTS.map((m) => ({ id: m.phase, label: m.label })) as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: MOMENTS[i].phase })) as Trace["steps"],
};
