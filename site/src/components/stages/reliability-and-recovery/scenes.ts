// A stalled loader read against the freshness budget (content/claims/i2.md, claims 2 to 7). Every row is computed by
// rules.ts from our assumptions; none of it is a run. The ready frame is "nothing read yet".
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { stall, type Stall } from "./rules";

export type Frame = { read: Stall | null; alerts: string };

const alertsOf = (s: Stall) => [s.page ? "page" : "", s.ticket ? "ticket" : ""].filter(Boolean).join(", ") || "none";

/** Minutes after the last good publish at each step. */
export const AT = [0, 120, 129, 164, 180, 552] as const;

/** What is on screen at each step; frame 0 is the ready state. */
export const FRAMES: readonly Frame[] = [{ read: null, alerts: "none" }, ...AT.map((t) => ({ read: stall(t), alerts: alertsOf(stall(t)) }))];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["The loader stops", "The loader stops after its last good publish, so the table's age starts to grow."],
  ["Two hours old", "At 120 minutes the table is 2 hours old: still good, no bad minute yet."],
  ["The page fires", "Burn 15 is at least 14.4, so the page fires, about 2 hours 9 minutes in."],
  ["The ticket opens", "44 bad minutes in 3 days is a burn above 1, so the ticket opens."],
  ["A full hour is bad", "An hour of bad minutes is a burn of 100, which spends the budget in 7.2 hours."],
  ["The budget is spent", "The whole budget of 432 bad minutes is used; one more misses the objective."],
] as const;

const scene: Scene = {
  id: "reliability-and-recovery",
  name: "A loader that stops",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 2 ? "stall" : i < 4 ? "alerts" : "budget");
export const trace: Trace = {
  ...base,
  phases: [{ id: "stall", label: "Stall" }, { id: "alerts", label: "Alerts" }, { id: "budget", label: "Budget" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
