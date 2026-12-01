// A replay of 30 days beside the live job, then the switch (content/claims/f1.md, claim 16 and the publish protocol).
// Nothing here is a run: the counts come from rules.ts with the rates the sheet states, the rest is the example we state.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { behindAfter, catchUpSeconds, eventsIn, hours } from "./rules";

export type Frame = { log: string; v1: string; v2: string; view: string };

export const PER_DAY = 5_000_000;
export const REBUILD_DAYS = 30;
export const KEPT_DAYS = 35;
export const PROCESSED_A_SECOND = 5_000;

const backlog = eventsIn(REBUILD_DAYS, PER_DAY);
export const REPLAY_SECONDS = catchUpSeconds(backlog, PROCESSED_A_SECOND, PER_DAY);
const half = Math.round(REPLAY_SECONDS / 2);

const count = (n: number) => n.toLocaleString("en-US");
/** The nearest million, so a midway count reads as a round figure. */
const million = (n: number) => count(Math.round(n / 1e6) * 1e6);
const hoursText = (seconds: number) => `${hours(seconds).toFixed(1)} hours`;

/** What is on screen at each step; frame 0 is the ready state. */
export const FRAMES: readonly Frame[] = (() => {
  const ready: Frame = {
    log: `keeps ${KEPT_DAYS} days`,
    v1: "live, writes revenue_v1, wrong for 30 days",
    v2: "not started",
    view: "reads revenue_v1",
  };
  const checked: Frame = { ...ready, log: `keeps ${KEPT_DAYS} days, holds the first affected day, start offsets recorded` };
  const started: Frame = { ...checked, v2: `reads from the recorded offsets, ${count(backlog)} events behind` };
  const midway: Frame = { ...started, v2: `about ${million(behindAfter(backlog, PROCESSED_A_SECOND, PER_DAY, half))} events behind after ${hoursText(half)}` };
  const caught: Frame = { ...midway, v2: `caught up after ${hoursText(REPLAY_SECONDS)}, not yet readable` };
  const compared: Frame = { ...caught, v2: "every closed day compared with v1 and with the source's ride count" };
  const switched: Frame = { ...compared, v1: "still running, for a rollback", view: "reads revenue_v2 from the first rebuilt day" };
  return [ready, checked, started, midway, caught, compared, switched];
})();

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Check what the log holds", "The oldest kept message must cover the first affected day, with margin."],
  ["Start v2 beside v1", "A new group reads from the recorded offsets and writes only revenue_v2."],
  ["v2 works off the backlog", "It gains the gap between its speed and the arrivals while v1 keeps serving."],
  ["v2 is caught up", "Its read position is near the log's end, but the dashboard still reads revenue_v1."],
  ["Compare day by day", "revenue_v2 becomes readable only after every closed day is compared and explained."],
  ["Switch the view", "One release step points the view at revenue_v2, and pointing it back is the rollback."],
] as const;

const scene: Scene = {
  id: "batch-stream-or-replay",
  name: "A replay beside the live job",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const PHASES = ["check", "replay", "replay", "replay", "compare", "switch"];
export const trace: Trace = {
  ...base,
  phases: [{ id: "check", label: "Check" }, { id: "replay", label: "Replay" }, { id: "compare", label: "Compare" }, { id: "switch", label: "Switch" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: PHASES[i] })) as Trace["steps"],
};
