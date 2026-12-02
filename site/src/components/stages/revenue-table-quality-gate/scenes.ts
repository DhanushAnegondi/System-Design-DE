// The day 2026-11-28 through two attempts and a restatement (content/claims/g12.md, PQ-10). Every figure is read from the
// DuckDB run in data/revenue-table-quality-gate: the six gate results, the published state and the difference. The
// staged line count and sum of the first attempt are arithmetic on those results.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import cases from "@/generated/quality/revenue-gate-cases.json";
import capture from "@/generated/quality/revenue-gate.json";
import type { Trace } from "@/player/types";

export const count = (n: number) => n.toLocaleString("en-US");
/** Whole pence: 123,900 pence. */
export const pence = (n: number) => `${count(n)} pence`;

const { lines: LINES, net_pence: NET } = capture;
const PENCE = 420;
const first = capture.attempt_1.gate;
const second = capture.attempt_2.gate;
const approved = cases.cases.restatement_approved;
const [, restatedLines, restatedNet] = approved.state.revenue[0] as [string, number, number];
const [REPLACES, , PUBLISHED, CANDIDATE] = approved.difference[0] as [number, string, number, number];

/** Staged lines and sum of attempt 1: the refunds are missing, each worth minus 420 pence. */
export const DROPPED = first.missing_lines;
export const STAGED_FIRST = LINES - DROPPED;
export const SUM_FIRST = NET + DROPPED * PENCE;
export const REVISED = { lines: restatedLines, net: restatedNet };

export const BOXES = [
  { id: "billing", title: "Billing: day 2026-11-28" },
  { id: "attempt", title: "Attempt and gate" },
  { id: "publish", title: "Publish" },
  { id: "finance", title: "Finance sees" },
] as const;
export type Box = (typeof BOXES)[number]["id"];

export type Frame = {
  rows: Record<Box, readonly (readonly [string, string])[]>;
  focus: readonly Box[];
};

const none = "-";
const failing = (gate: Record<string, number>) => {
  const bad = Object.entries(gate).filter(([, n]) => n > 0);
  return bad.length ? bad.map(([name, n]) => `${name} ${n}`).join(", ") : "none";
};
const results = (gate: Record<string, number>) => `${Object.keys(gate).length} of 6, ${Object.values(gate).filter((n) => n > 0).length} failing`;

const blank: Frame["rows"] = {
  billing: [["revision", none], ["manifest", none], ["control total", none]],
  attempt: [["attempt", none], ["staged", none], ["results", none], ["failing", none]],
  publish: [["six zero results", none], ["newer revision", none], ["approval", none]],
  finance: [["day state", "not published"], ["GBP", none]],
};
const rows = (change: Partial<Frame["rows"]>): Frame["rows"] => ({ ...blank, ...change });

const closed = rows({ billing: [["revision", "1"], ["manifest", `${LINES} lines`], ["control total", `GBP ${LINES} lines, ${pence(NET)}`]] });
const built = { ...closed, attempt: [["attempt", "1"], ["staged", `${STAGED_FIRST} lines, ${pence(SUM_FIRST)}`], ["results", none], ["failing", none]] } as Frame["rows"];
const gated = { ...built, attempt: [["attempt", "1"], ["staged", `${STAGED_FIRST} lines, ${pence(SUM_FIRST)}`], ["results", results(first)], ["failing", failing(first)]] } as Frame["rows"];
const refused = { ...gated, publish: [["six zero results", "no"], ["newer revision", "yes"], ["approval", "not needed"]] } as Frame["rows"];
const fixed = {
  ...closed,
  attempt: [["attempt", "2"], ["staged", `${LINES} lines, ${pence(NET)}`], ["results", results(second)], ["failing", failing(second)]],
  publish: blank.publish,
} as Frame["rows"];
const [, shownLines, shownNet] = capture.attempt_2.state.revenue[0] as [string, number, number];
const published = {
  ...fixed,
  publish: [["six zero results", "yes"], ["newer revision", "yes"], ["approval", "not needed"]],
  finance: [["day state", `revision ${capture.attempt_2.state.publication[0]}`], ["GBP", `${shownLines} lines, ${pence(shownNet)}`]],
} as Frame["rows"];
const correction = {
  ...published,
  billing: [["revision", "2"], ["manifest", `${REVISED.lines} lines`], ["control total", `GBP ${REVISED.lines} lines, ${pence(REVISED.net)}`]],
  attempt: [["attempt", "3"], ["difference", `GBP ${count(PUBLISHED)} to ${count(CANDIDATE)} pence`], ["results", results(second)], ["failing", failing(second)]],
  publish: [["six zero results", "yes"], ["newer revision", "yes"], ["approval", "none yet"]],
} as Frame["rows"];
const restate = {
  ...correction,
  publish: [["six zero results", "yes"], ["newer revision", "yes"], ["approval", `names revision ${REPLACES}`]],
  finance: [["day state", `revision ${approved.state.publication[0]}`], ["GBP", `${REVISED.lines} lines, ${pence(REVISED.net)}`]],
} as Frame["rows"];

/** What is on screen at each step; frame 0 is "nothing has happened yet". Each focus is the boxes that change. */
export const FRAMES: readonly Frame[] = [
  { rows: blank, focus: [] },
  { rows: closed, focus: ["billing"] },
  { rows: built, focus: ["attempt"] },
  { rows: gated, focus: ["attempt"] },
  { rows: refused, focus: ["publish"] },
  { rows: fixed, focus: ["attempt", "publish"] },
  { rows: published, focus: ["publish", "finance"] },
  { rows: correction, focus: ["billing", "attempt", "publish"] },
  { rows: restate, focus: ["publish", "finance"] },
];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Close", `Billing closes the day: ${LINES} lines, ${pence(NET)}.`],
  ["Build", `Attempt 1 loads ${STAGED_FIRST} lines: it dropped the ${DROPPED} refunds.`],
  ["Gate", `Two checks fail: missing_lines ${first.missing_lines} and control_totals ${first.control_totals}.`],
  ["Refused", "The publish finds no six zero results and changes nothing. Finance sees no number."],
  ["Fix", `Attempt 2 loads all ${LINES} lines and the six checks are zero.`],
  ["Publish", `One transaction publishes revision 1: ${LINES} lines, ${pence(NET)}.`],
  ["Correct", `Billing closes revision 2. Attempt 3 passes, but with no approval nothing changes.`],
  ["Approve", `The approval names revision ${REPLACES}. The publish writes ${REVISED.lines} lines, ${pence(REVISED.net)}.`],
] as const;

const PHASES = [
  { id: "block", label: "Block" },
  { id: "publish", label: "Publish" },
  { id: "restate", label: "Restate" },
];
const PHASE_OF = ["block", "block", "block", "block", "publish", "publish", "restate", "restate"];

const scene: Scene = {
  id: "revenue-table-quality-gate",
  name: "Day 2026-11-28",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// The cast is safe: there are always three phases.
export const trace: Trace = {
  ...base,
  phases: PHASES as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: PHASE_OF[i] })) as Trace["steps"],
};
export const CAPTIONS = STEPS.map(([, text]) => text);
