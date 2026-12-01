// The late map read four ways: input, event time, state, checkpoints (content/claims/d7.md, "Walk").
// Readings are assumed, not captured: a checkpoint every minute and Flink's default 10-minute timeout.
// The ready frame is "nothing read yet".
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { CHECKPOINT } from "./rules";

export type Verdict = "ok" | "warn" | "unknown";
export type Question = "input" | "delay" | "state" | "checkpoints";
type Frame = { rows: Record<Question, [reading: string, verdict: Verdict]>; busy: readonly string[]; suspect: string };

export const QUESTIONS: Record<Question, string> = {
  input: "Is input waiting?",
  delay: "How late is event time?",
  state: "How much is remembered?",
  checkpoints: "Can the job recover?",
};

const unread: Frame["rows"] = { input: ["not read yet", "unknown"], delay: ["not read yet", "unknown"], state: ["not read yet", "unknown"], checkpoints: ["not read yet", "unknown"] };
const input: Frame["rows"] = { ...unread, input: ["pendingRecords is rising", "warn"] };
const delay: Frame["rows"] = { ...input, delay: ["about 20 minutes, records pending", "warn"] };
const state: Frame["rows"] = { ...delay, state: ["full size steady", "ok"] };
const checkpoints: Frame["rows"] = {
  ...state,
  checkpoints: [`last done ${CHECKPOINT.lastDoneMinutesAgo} minutes ago, next waiting ${CHECKPOINT.waitingMinutes} of ${CHECKPOINT.timeoutMinutes} minutes`, "warn"],
};
const slow = ["source: back pressured 800", "window: back pressured 700", "sink: busy 990"];

/** What is on screen at each step: each question's reading and verdict, who is slow, the first suspect. */
export const FRAMES: readonly Frame[] = [
  { rows: unread, busy: [], suspect: "none yet" },
  { rows: input, busy: [], suspect: "none yet" },
  { rows: delay, busy: [], suspect: "none yet" },
  { rows: delay, busy: slow, suspect: "the sink" },
  { rows: state, busy: slow, suspect: "the sink" },
  { rows: checkpoints, busy: slow, suspect: "the sink" },
  { rows: checkpoints, busy: slow, suspect: "the sink, then the counts table" },
];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Is input waiting?", "pendingRecords is rising, so records wait. How long they wait is the next question."],
  ["How late is event time?", "The map is about 20 minutes behind and records are pending, so the job is slow, not idle."],
  ["Where is it slow?", "Source and window are back pressured; the sink, busy 990, is the limit."],
  ["How much is remembered?", "The full checkpoint size is steady, so state is not the first suspect."],
  ["Can the job recover?", "Last checkpoint done 8 minutes ago; the next waits 7 and is discarded at 10 minutes."],
  ["Put them together", "Input waits, time is late, checkpoints stall, state is steady. Suspect: the sink's store."],
] as const;

const scene: Scene = {
  id: "streaming-monitoring",
  name: "A map 20 minutes late",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 3 ? "delay" : i < 5 ? "recover" : "reading");
export const trace: Trace = {
  ...base,
  phases: [{ id: "delay", label: "Delay" }, { id: "recover", label: "Memory and recovery" }, { id: "reading", label: "Reading" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
