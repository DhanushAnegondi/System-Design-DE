// One finance run for three published days (content/claims/e6.md, claim 2 and the practice set). Nothing here is a
// run: the days a consumer reads and builds come from plan() in rules.ts, the rest is the example we state.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { plan, type ReadyRows } from "./rules";

export type Frame = { rides: string; fares: string; run: string; record: string };

const list = (days: string[]) => `${days.join(", ")} Mar`;
const three = { "6": 1, "7": 1, "8": 1 };
const both: ReadyRows = { rides: three, fares: three };
const result = plan(both, {});

/** What is on screen at each step; frame 0 is the ready state. */
export const FRAMES: readonly Frame[] = (() => {
  const ready: Frame = { rides: "none yet", fares: "none yet", run: "not started", record: "nothing built" };
  const one: Frame = { ...ready, rides: "6 Mar, version 1", run: "waiting: fares has not updated" };
  const more: Frame = { ...one, rides: `${list(Object.keys(three))}, version 1`, run: "waiting: fares has not updated" };
  const merged: Frame = { ...more, fares: `${list(Object.keys(three))}, version 1`, run: "one run starts, both assets updated" };
  const read: Frame = { ...merged, run: `reads ready rows newer than its record: ${list(result.read)}` };
  const built: Frame = { ...read, run: `built ${list(result.build)}, where both inputs are ready` };
  const recorded: Frame = { ...built, record: `${list(result.build)}: rides version 1, fares version 1` };
  return [ready, one, more, merged, read, built, recorded];
})();

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Ingestion publishes 6 March", "The ready row is set, then the asset update follows. Finance still waits for fares."],
  ["Then 7 and 8 March", "Two more rides updates arrive. Finance still waits: fares has not updated."],
  ["fares publishes once", "Both assets have updated, so one finance run starts, not one per day."],
  ["It compares ready rows", "It reads every ready row newer than its record, not just the day of this run."],
  ["It builds the ready days", "6, 7 and 8 March have both inputs ready, so all three are built."],
  ["It records what it used", "Its ready row names rides and fares versions, so a run with no newer input is refused."],
] as const;

const scene: Scene = {
  id: "orchestration-at-platform-scale",
  name: "One finance run for three days",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const PHASES = ["publish", "publish", "merge", "compare", "build", "build"];
export const trace: Trace = {
  ...base,
  phases: [{ id: "publish", label: "Publish" }, { id: "merge", label: "Merge" }, { id: "compare", label: "Compare" }, { id: "build", label: "Build" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: PHASES[i] })) as Trace["steps"],
};

