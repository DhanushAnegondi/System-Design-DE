// One writer at station S7: commit A, a crash before commit B, commits B and C, then compaction
// (content/claims/c7.md, "The stage"). The ready frame is "nothing has arrived".
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export type FileState = "open" | "committed" | "never committed" | "old snapshots only";
type Frame = { arrived: number; files: Record<string, FileState>; reader: number; snapshot: string };

const a: Record<string, FileState> = { f1: "committed" };
const lost: Record<string, FileState> = { ...a, f2: "never committed" };
const b: Record<string, FileState> = { ...lost, f3: "committed" };

/** What is on screen at each step: rides arrived (r1 up to), each data file, rides a new reader sees. */
export const FRAMES: readonly Frame[] = [
  { arrived: 0, files: {}, reader: 0, snapshot: "none" },
  { arrived: 2, files: { f1: "open" }, reader: 0, snapshot: "none" },
  { arrived: 2, files: a, reader: 2, snapshot: "A" },
  { arrived: 4, files: { ...a, f2: "open" }, reader: 2, snapshot: "A" },
  { arrived: 4, files: lost, reader: 2, snapshot: "A" },
  { arrived: 4, files: { ...lost, f3: "open" }, reader: 2, snapshot: "A" },
  { arrived: 4, files: b, reader: 4, snapshot: "B" },
  { arrived: 6, files: { ...b, f4: "committed" }, reader: 6, snapshot: "C" },
  { arrived: 6, files: { f1: "old snapshots only", f2: "never committed", f3: "old snapshots only", f4: "old snapshots only", f5: "committed" }, reader: 6, snapshot: "D (compaction)" },
];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["r1 and r2 arrive", "The writer puts them in data file f1. A new reader still sees an empty table."],
  ["Commit A", "The table's metadata is swapped. A new reader now sees r1 and r2."],
  ["r3 and r4 arrive", "They go into f2, which no commit names yet. Readers still see r1 and r2."],
  ["The writer dies", "It dies before its next checkpoint completes. f2 is left behind, and readers never saw it."],
  ["Restart and read again", "It restarts from the last checkpoint and reads r3 and r4 again, into f3."],
  ["Commit B", "Readers now see r1 to r4, each once. The unfinished f2 never showed."],
  ["r5, r6 and commit C", "r6 belongs to an earlier hour, so that hour changed after it was read."],
  ["Compaction", "f5 replaces f1, f3 and f4 for new snapshots. Same six rows, one file."],
] as const;

const scene: Scene = {
  id: "streaming-into-iceberg",
  name: "Three commits and a crash",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 2 ? "first" : i < 6 ? "crash" : "later");
export const trace: Trace = {
  ...base,
  phases: [{ id: "first", label: "First commit" }, { id: "crash", label: "Crash and replay" }, { id: "later", label: "Later" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
