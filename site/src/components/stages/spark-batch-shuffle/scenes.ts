// One night's job step by step (content/claims/b7.md). An illustration: nothing is run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

/** What has happened: the job, the read stage, the shuffle, the final stage, the write. */
export type Moment = { title: string; caption: string; job?: true; read?: true; shuffle?: true; final?: true; written?: true };

export const READY: Moment = { title: "", caption: "" };

export const MOMENTS: readonly Moment[] = [
  { title: "The files wait", caption: "40 GB of ride files. Nothing has run yet." },
  { title: "The write starts a job", caption: "The filter waited until a result was needed.", job: true },
  { title: "Stage 1 reads", caption: "About 320 tasks, one for each slice of input.", job: true, read: true },
  { title: "The shuffle", caption: "Rows or partial totals move so each station's data meets.", job: true, read: true, shuffle: true },
  { title: "Stage 2 works by station", caption: "Switch the question: one task grows huge.", job: true, read: true, shuffle: true, final: true },
  { title: "The write", caption: "A stage succeeds once every partition has its result.", job: true, read: true, shuffle: true, final: true, written: true },
];

const scene: Scene = {
  id: "spark-batch-shuffle",
  name: "One job, two stages",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...MOMENTS.map((m, i) => ({ id: `m${i}`, title: m.title, text: m.caption, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 2 ? "job" : i < 4 ? "move" : "finish");
export const trace: Trace = {
  ...base,
  phases: [{ id: "job", label: "The job" }, { id: "move", label: "Read and move" }, { id: "finish", label: "Finish" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
