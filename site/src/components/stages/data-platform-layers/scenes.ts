// One ride day, layer by layer (content/claims/e1.md, "Example values"). Every row is our example, not a run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { decide, onScreen, type Day } from "./rules";

export type Frame = { when: string; storage: string; task: string; compute: string; table: string; dash: string; crash: string };

const V1: Day = { version: 1, rides: 1180, final: false };
const V2: Day = { version: 2, rides: 1212, final: true };

/** What our job does, in the words of the compute box. */
function job(stored: readonly Day[], list: Day | null, snapshot: number) {
  const out = decide(stored, list);
  if (out === "publish") return `writes the day from ${snapshot}`;
  if (out === "stale") return `writes nothing: stored v${stored[0].version} is higher`;
  return "our job writes nothing";
}

const ready: Frame = {
  when: "21 Nov, before the night run",
  storage: "no list",
  task: "no run yet",
  compute: "idle",
  table: "snapshot 101, no row for the day",
  dash: onScreen(null),
  crash: "",
};
const old: Frame = { ...ready, when: "21 Nov, 01:00, old job", task: "task green", compute: "old job appends 0", table: "a commit adds a 0 row", dash: "0 rides" };
const ours: Frame = { ...ready, when: "21 Nov, 01:00, our job", task: "no list, no publish", compute: job([], null, 101) };
const alerted: Frame = { ...ours, when: "21 Nov, 06:00", task: "alert: day with no row" };
const listed: Frame = {
  ...alerted,
  when: "21 Nov, 10:30",
  storage: "list v1: 3 files, 1,180 rides",
  crash: "If the source dies after the files and before the list, nothing is published.",
};
const first: Frame = {
  ...listed,
  when: "22 Nov, 01:00",
  task: "run for v1 succeeds",
  compute: job([], V1, 101),
  table: "snapshot 102, row at v1",
  dash: onScreen(V1),
  crash: "If the job dies after writing files and before its commit, readers still see snapshot 101 and the files are orphans.",
};
const late: Frame = { ...first, when: "22 Nov, 09:15", storage: "list v2: 4 files, 1,212 rides, complete", crash: "" };
const second: Frame = {
  ...late,
  when: "23 Nov, 01:00",
  task: "run for v2 succeeds",
  compute: job([V1], V2, 102),
  table: "snapshot 103, row at v2",
  dash: onScreen(V2),
  crash: "If the job dies after the commit and before success is recorded, a retry (the task has 2 retries) finds v2 and writes nothing.",
};
const rerun: Frame = {
  ...second,
  when: "later, a rerun of v1",
  task: "v1 rerun succeeds: stale version",
  compute: job([V2], V1, 103),
  crash: "",
};

/** What is on screen at each step; frame 0 is the ready state. */
export const FRAMES: readonly Frame[] = [ready, old, ours, alerted, listed, first, late, second, rerun];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["A green task, a 0", "The old job lists the folder, finds nothing, appends 0, and its task shows success."],
  ["No list, no publish", "Same night, our job instead: no input list, so it publishes nothing for the day."],
  ["The gap is seen", "At 06:00 the freshness check alerts, because the day still has no row."],
  ["The list arrives", "The source lands 3 files and list v1 with 1,180 rides, not marked complete."],
  ["The first commit", "The commit moves the catalog to snapshot 102: only now does the table change."],
  ["A late file", "List v2 names 4 files, one of them late, with 1,212 rides, and is marked complete."],
  ["The correction", "Stored 1 is below 2: commit 103. A reader on 102 keeps it until it refreshes."],
  ["An old rerun", "A rerun of v1 finds 2 stored, writes nothing and succeeds with a stale version log."],
] as const;

const scene: Scene = {
  id: "data-platform-layers",
  name: "One ride day",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 3 ? "morning" : i < 5 ? "publish" : "correct");
export const trace: Trace = {
  ...base,
  phases: [{ id: "morning", label: "The morning" }, { id: "publish", label: "Publish" }, { id: "correct", label: "Correct" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
