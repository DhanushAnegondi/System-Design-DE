// One run, the report for 8 March, step by step (content/claims/b6.md). An illustration: nothing is run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

/** What has appeared: the run, its date labels, the ride day, the finished tasks. */
export type Moment = { title: string; caption: string; run?: true; labels?: true; ride?: true; done?: true };

export const READY: Moment = { title: "", caption: "" };

export const MOMENTS: readonly Moment[] = [
  { title: "Rides happen on 8 March", caption: "We want a report for this day. No run exists yet." },
  { title: "The 8th ends", caption: "This report's run is scheduled for 9 March 00:00.", run: true },
  { title: "One run, two date labels", caption: "Switch timetable: the logical date moves by a day.", run: true, labels: true },
  { title: "The code names the ride day", caption: "Each timetable needs its own rule. Both give 8 March.", run: true, labels: true, ride: true },
  { title: "Four tasks, then the report", caption: "All four succeed, and the report says 8 March.", run: true, labels: true, ride: true, done: true },
];

const scene: Scene = {
  id: "airflow-dag-run",
  name: "One run, two timetables",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...MOMENTS.map((m, i) => ({ id: `m${i}`, title: m.title, text: m.caption, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 2 ? "day" : i < 4 ? "labels" : "tasks");
export const trace: Trace = {
  ...base,
  phases: [{ id: "day", label: "The day" }, { id: "labels", label: "The labels" }, { id: "tasks", label: "The tasks" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
