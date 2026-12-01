// One minute of station s12 crossing the seam (content/claims/f4.md, claims 9 to 11 and the publish protocol).
// Nothing here is a run: the counts 41 and 43 are the example we state, and every minute comes from rules.ts.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { at, clock, closedThrough, entryOf, seamOf } from "./rules";

export type Frame = { files: string; lake: string; serving: string; seam: string; dash: string };

const MINUTE = at(10, 20);
const NEWEST = [at(10, 28), at(10, 27), at(10, 31)];
const FIRST = at(10, 14);
const BACKFILL = at(10, 9);
const closed = closedThrough(NEWEST);
const slowest = Math.min(...NEWEST);
const kept = entryOf(BACKFILL, [closed]);

const minute = clock(MINUTE);
const first = seamOf(FIRST);
const second = seamOf(closed);

/** What is on screen at each step; frame 0 is the ready state. */
export const FRAMES: readonly Frame[] = (() => {
  const ready: Frame = {
    files: `s12 at ${minute} has 43 events. Newest event in each partition: ${NEWEST.map(clock).join(", ")}`,
    lake: `snapshot 1, closed through ${clock(FIRST)}. No row for ${minute} yet`,
    serving: `s12 at ${minute} is 41. Two events came after the 2-minute allowance and were dropped`,
    seam: `S = ${clock(first)}, from snapshot 1`,
    dash: `${minute} shows 41, from the serving store`,
  };
  const closing: Frame = { ...ready, lake: `run closes through ${clock(closed)}: the slowest partition is at ${clock(slowest)}, 2 minutes past the end of ${clock(closed)}` };
  const committed: Frame = { ...closing, lake: `snapshot 2 commits with the counts and the entry ${clock(closed)}. ${minute} is 43`, seam: `${ready.seam}. Snapshot 2 is not indexed yet` };
  const pinned: Frame = { ...committed, serving: `s12 at ${minute} is 41, not read: it is before S`, seam: `S = ${clock(second)}, from snapshot 2`, dash: `${minute} shows 43, from the lake` };
  const backfill: Frame = { ...pinned, lake: `snapshot 3, from a backfill whose own newest closed minute is ${clock(BACKFILL)}, keeps the entry ${clock(kept)}`, seam: `S = ${clock(seamOf(kept))}, from snapshot 3: it did not move back` };
  return [ready, closing, committed, pinned, backfill];
})();

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Close the minutes", "The lake run closes only minutes the slowest partition is 2 minutes past."],
  ["Commit snapshot 2", "Snapshot 2 commits the counts with the entry, but the API cannot see it yet."],
  ["Pin it and read", "Pinned to snapshot 2, 10:20 comes from the lake, so 41 becomes 43."],
  ["A backfill commits", "A backfill's commit keeps the entry at 10:24, so S never moves back."],
] as const;

const scene: Scene = {
  id: "realtime-analytics-serving",
  name: "One minute crossing the seam",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const PHASES = ["close", "commit", "read", "read"];
export const trace: Trace = {
  ...base,
  phases: [{ id: "close", label: "Close" }, { id: "commit", label: "Commit" }, { id: "read", label: "Read" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: PHASES[i] })) as Trace["steps"],
};
