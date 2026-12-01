// One shared warehouse against two pools (content/claims/e3.md, "Queue walk"). A simulation, not a run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { queued, waitSeconds, WALK } from "./rules";

export type Frame = { when: string; running: string; waiting: string; warehouse: string; athena: string };

const light = `${(WALK.perMinute / 60) * WALK.seconds} dashboard queries`;
const beside = `the long scan and ${WALK.besideScan} dashboard queries`;
const drained = `the scan ends; ${WALK.level} dashboard queries`;

const ready: Frame = { when: "Monday, before the scan", running: light, waiting: "0 waiting", warehouse: `${light}, 0 waiting`, athena: "no scan yet" };
const start: Frame = { ...ready, when: "minute 0: the scan starts", running: beside, waiting: `0 waiting, ${queued(1)} more each minute`, athena: "runs the long scan" };
const five: Frame = { ...start, when: "minute 5", waiting: `${queued(5)} waiting; a new one waits ${waitSeconds(5)} s` };
const peak: Frame = { ...five, when: "minute 10", running: drained, waiting: `${queued(10)} waiting`, athena: "the scan has ended" };
const drain: Frame = { ...peak, when: "minute 11", running: `${WALK.level} dashboard queries`, waiting: `${queued(11)} waiting` };
const empty: Frame = { ...drain, when: "about minute 13.3", running: light, waiting: "0 waiting" };

/** What is on screen at each step; frame 0 is the ready state. */
export const FRAMES: readonly Frame[] = [ready, start, five, peak, drain, empty];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["The scan starts", "One pool: 30 arrive a minute, 4 slots finish 6 each, 24. Two pools: nothing changes."],
  ["Minute 5", "A query arriving now stands behind 30 others, served 24 a minute, before its own run."],
  ["The peak", "Same scan, two results: a queue in the shared pool, none on the dashboard's own warehouse."],
  ["The queue drains", "All 8 are free again: 48 finish a minute and 30 arrive, so 18 fewer wait each minute."],
  ["Empty again", "About 3.3 minutes after the scan the queue is empty; timeout 0 cancelled nothing."],
] as const;

const scene: Scene = {
  id: "query-engines-over-the-lake",
  name: "One pool against two",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
export const trace: Trace = {
  ...base,
  phases: [{ id: "scan", label: "The scan" }, { id: "drain", label: "The drain" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: i < 3 ? "scan" : "drain" })) as Trace["steps"],
};
