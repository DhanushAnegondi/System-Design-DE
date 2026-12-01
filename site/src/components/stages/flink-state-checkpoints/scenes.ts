// One crash after checkpoint 7 (content/claims/c5.md, "The stage"). The ready frame is "checkpoint 7 complete".
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { recover } from "./rules";

const SAVED = { count: 40, offset: 100 };
const { after } = recover(SAVED, 4);
const NEW = [41, 42, 43, 44];
const four = NEW.join(" ");
const seven = "7: count 40, next offset 100";
const eight = `8: count ${after}, next offset 104`;

/** What is on screen at each step: Flink's memory, the last completed checkpoint, then the three sinks. */
export const FRAMES = [
  { state: "40", checkpoint: seven, append: "none since 40", upsert: "S7 = 40", txn: "nothing new" },
  { state: "44", checkpoint: seven, append: four, upsert: "S7 = 44", txn: "nothing new" },
  { state: "lost", checkpoint: seven, append: four, upsert: "S7 = 44", txn: "nothing new" },
  { state: "40", checkpoint: seven, append: four, upsert: "S7 = 44", txn: "nothing new" },
  { state: "44", checkpoint: seven, append: `${four} ${four}`, upsert: `S7 = ${NEW.join(", ")}`, txn: "nothing new" },
  { state: "44", checkpoint: eight, append: `${four} ${four}`, upsert: "S7 = 44", txn: "nothing new" },
  { state: "44", checkpoint: eight, append: `${four} ${four}`, upsert: "S7 = 44", txn: `${four}, once` },
] as const;

const STEPS = [
  ["Four rides arrive", "The job reads offsets 100 to 103 and counts to 44. The transaction is not committed yet."],
  ["The machine dies", "Memory is gone before checkpoint 8 completes. Rows already written stay written."],
  ["Restore checkpoint 7", "The count goes back to 40 and reading goes back to offset 100, together."],
  ["Same crash, three results", "Replay counts to 44, not 48. The append sink repeats, the upsert row steps back and climbs again."],
  ["Checkpoint 8 completes", "Count and position are saved. The commit is drawn as its own step."],
  ["The transaction commits", "A committed-only reader that can advance now sees 41 to 44, each once."],
] as const;

const scene: Scene = {
  id: "flink-state-checkpoints",
  name: "One crash, three sinks",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 1 ? "before" : i < 3 ? "crash" : "replay");
export const trace: Trace = {
  ...base,
  phases: [{ id: "before", label: "Before" }, { id: "crash", label: "Crash and restore" }, { id: "replay", label: "Replay" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
