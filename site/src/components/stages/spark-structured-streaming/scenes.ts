// Two micro-batches step by step (content/claims/c3.md, "The stage"). An illustration of our rules: nothing is run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

/** The events of each write attempt, in order: batch 0, batch 1, batch 1 again. */
export const ATTEMPTS = [["e1", "e2", "e3"], ["e4", "e5", "e6"], ["e4", "e5", "e6"]] as const;

const BATCH_0 = "partition 0: offsets 0 to 1. partition 1: offset 0.";
const BATCH_1 = "partition 0: offset 2. partition 1: offsets 1 to 2.";

/** What the checkpoint says, how many write attempts reached the database, and what the query last did. */
/** `focus` is the one box lit at this step. */
export type Moment = { title: string; caption: string; focus: "checkpoint" | "query" | "rows" | null; recorded: string; offsets: string; complete: string; written: number; query: string };

export const READY: Moment = { title: "", caption: "", focus: null, recorded: "none yet", offsets: "no offsets recorded", complete: "none yet", written: 0, query: "waiting" };

export const MOMENTS: readonly Moment[] = [
  { title: "Batch 0 planned", caption: "Offsets are recorded before the work.", focus: "checkpoint", recorded: "batch 0", offsets: BATCH_0, complete: "none yet", written: 0, query: "planned batch 0" },
  { title: "Batch 0 done", caption: "Three rows stored, batch 0 complete.", focus: "rows", recorded: "batch 0", offsets: BATCH_0, complete: "batch 0", written: 1, query: "finished batch 0" },
  { title: "Batch 1 planned", caption: "The next offsets are recorded.", focus: "checkpoint", recorded: "batch 1", offsets: BATCH_1, complete: "batch 0", written: 1, query: "planned batch 1" },
  { title: "Crash", caption: "Rows stored, batch 1 not yet complete.", focus: "query", recorded: "batch 1", offsets: BATCH_1, complete: "batch 0", written: 2, query: "died after the database commit" },
  { title: "Batch 1 again", caption: "The key refuses repeats: still 6 rows.", focus: "rows", recorded: "batch 1", offsets: BATCH_1, complete: "batch 1", written: 3, query: "restarted, ran batch 1 again" },
];

const scene: Scene = {
  id: "spark-structured-streaming",
  name: "Two micro-batches and one crash",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...MOMENTS.map((m, i) => ({ id: `m${i}`, title: m.title, text: m.caption, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 2 ? "zero" : i < 4 ? "one" : "restart");
export const trace: Trace = {
  ...base,
  phases: [{ id: "zero", label: "Batch 0" }, { id: "one", label: "Batch 1" }, { id: "restart", label: "Restart" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
