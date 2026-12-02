// One night's batch, step by step (content/claims/d2.md, "The stage" and "Crash points"): what staging holds, what
// billing reads from main, what billing would read if the load wrote straight to main, and the audit verdict.
// The ready frame is "nothing yet"; the last step is the settled state.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

type Frame = { staging: string; main: string; direct: string; verdict: string };

const DAY = "2026-11-28";
const PREVIOUS = "2026-11-27";
const rides = (n: number) => `${DAY}, ${n} rides`;
const attempt = (n: number, count: number) => `attempt ${n}: ${count} rides`;

/** What is on screen at each step; frame 0 is "nothing yet". */
export const FRAMES: readonly Frame[] = [
  { staging: "nothing yet", main: "nothing yet", direct: "nothing yet", verdict: "none" },
  { staging: "none", main: PREVIOUS, direct: PREVIOUS, verdict: `${PREVIOUS}: pass` },
  { staging: attempt(1, 297), main: PREVIOUS, direct: rides(297), verdict: "none yet" },
  { staging: attempt(1, 297), main: PREVIOUS, direct: `${rides(297)}, wrong`, verdict: "fail, held" },
  { staging: attempt(2, 300), main: PREVIOUS, direct: `${rides(300)}; 297 was already read`, verdict: "none yet" },
  { staging: attempt(2, 300), main: PREVIOUS, direct: rides(300), verdict: "pass" },
  { staging: attempt(2, 300), main: PREVIOUS, direct: rides(300), verdict: "pass, not published" },
  { staging: attempt(2, 300), main: rides(300), direct: rides(300), verdict: "pass, published" },
  { staging: attempt(2, 300), main: rides(300), direct: rides(300), verdict: "pass, published" },
];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Yesterday is published", `Billing reads ${PREVIOUS}. Nothing is staged.`],
  ["Attempt 1 writes 297 rides", `Into its own staging place. Billing still reads ${PREVIOUS}.`],
  ["The audit finds 3 missing", `Held. Billing still reads ${PREVIOUS}; without staging it holds 297 rides.`],
  ["Attempt 2 writes 300 rides", "A new staging place for the retry, so no ride is stored twice."],
  ["The audit passes", "It read exactly the 300 rides that will be published."],
  ["The publisher crashes", `Nothing was committed, so billing still reads ${PREVIOUS}.`],
  ["Publish runs again", `One transaction. Billing now reads ${DAY} with 300 rides.`],
  ["A crash after the commit", "The rerun finds the day already at this revision and changes nothing."],
] as const;

const scene: Scene = {
  id: "pipeline-tests-write-audit-publish",
  name: "One night through staging, audit and publish",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 3 ? "bad" : i < 5 ? "retry" : "switch");
export const trace: Trace = {
  ...base,
  phases: [{ id: "bad", label: "A bad attempt" }, { id: "retry", label: "The retry" }, { id: "switch", label: "A crash and the switch" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
