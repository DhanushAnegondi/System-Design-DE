// One payment, p7001, through the seven steps of content/claims/g11.md (claims 3, 4, 5, 17 and 27), with the store answering or
// too slow. A simulation of the sheet's arithmetic: every time is a limit from the budget, nothing is run. The ready frame is "nothing yet".
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export const BOXES = [
  { id: "payment", title: "Payment" },
  { id: "features", title: "Features" },
  { id: "decision", title: "Decision" },
  { id: "record", title: "Record" },
  { id: "clock", title: "Clock" },
] as const;
export type Box = (typeof BOXES)[number]["id"];
export type Frame = Record<Box, string>;

export const VARIANTS = [
  { value: "answers", label: "Store answers" },
  { value: "slow", label: "Store slow" },
] as const;
export type Variant = (typeof VARIANTS)[number]["value"];

const blank: Frame = { payment: "-", features: "-", decision: "-", record: "-", clock: "-" };

/** What each box says at each step, for one variant. A value is at most 100 characters: three lines at 390 px, with the box height fixed (stage.tsx). */
function steps(variant: Variant): readonly Frame[] {
  const slow = variant === "slow";
  const rows: Partial<Frame>[] = [
    { payment: "p7001: 49.00 on card c9a at shop m204 arrives and is checked", clock: "10 ms of 500 used, by the limits" },
    { record: "the shop's key is new in payments, so p7001 is scored", clock: "25 ms of 500 used" },
    slow
      ? { features: "no answer within 100 ms: one attempt, no retry, so the read counts as failed, not as no history", clock: "125 ms of 500 used: the 100 ms deadline ran out" }
      : { features: "card c9a: 4 payments in 10 min; shop m204: 22 of 30 declined in 1 h; probes fresh", clock: "125 ms of 500 used: both reads inside the 100 ms deadline" },
    slow
      ? { decision: "fallback rule, 5 ms: 49.00 is over the 20.00 cap, so review; basis fallback_timeout", clock: "130 ms of 500 used" }
      : { decision: "score 70 = 40 + 30 + 0: card 4 + 1 = 5 in 10 min, shop 22 / 31 = 71 percent declined: review", clock: "145 ms of 500 used" },
    slow
      ? { record: "saved together: payment, decision review, basis fallback_timeout, no features, outbox row", clock: "190 ms of 500 used" }
      : { record: "saved together: payment, decision review, features used, outbox row", clock: "205 ms of 500 used" },
    slow
      ? { payment: "reply sent: review; the shop sees an ordinary answer", clock: "200 ms of 500 used; 300 ms of reserve" }
      : { payment: "reply sent: review", clock: "215 ms of 500 used; 285 ms of reserve" },
    slow
      ? { record: "above 1 percent of a minute's decisions the alert pages; an approval would wait for its second look" }
      : { features: "the stream adds p7001 to c9a and m204 about 175 ms later; the decision stays final" },
  ];
  // A box keeps its words from the step that set them until a later step changes them.
  return rows.reduce<Frame[]>((all, row) => [...all, { ...(all.at(-1) ?? blank), ...row }], []);
}

const same = (a: Frame, b: Frame, id: Box) => a[id] === b[id];
const framesOf = (variant: Variant): readonly { frame: Frame; focus: readonly Box[] }[] => {
  const all: readonly Frame[] = [blank, ...steps(variant)];
  /** What is on screen at each step; frame 0 is "nothing yet". The focus is the boxes whose text differs from the step before. */
  return all.map((frame, i) => ({ frame, focus: i === 0 ? [] : BOXES.map((b) => b.id).filter((id) => !same(all[i - 1], frame, id)) }));
};
export const FRAMES: Record<Variant, ReturnType<typeof framesOf>> = { answers: framesOf("answers"), slow: framesOf("slow") };

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Receive", "The payment arrives and is checked: a limit of 10 ms.", "request"],
  ["Look up", "The API looks for the shop's key in payments: a limit of 15 ms.", "request"],
  ["Read", "The card item and the shop item are read together, with a deadline of 100 ms.", "score"],
  ["Rules", "The score is worked out: a limit of 20 ms, or 5 ms on the fallback rule.", "score"],
  ["Save", "Payment, decision and outbox row commit together: a limit of 60 ms.", "answer"],
  ["Reply", "The reply goes to the shop: 10 ms, 215 ms in all, or 200 ms by fallback.", "answer"],
  ["After", "Afterwards the stream updates the features; a fallback, if taken, is on record.", "answer"],
] as const;

export const CAPTIONS = STEPS.map(([, text]) => text);

const PHASES = [
  { id: "request", label: "Request" },
  { id: "score", label: "Score" },
  { id: "answer", label: "Answer" },
];

const scene: Scene = {
  id: "payment-fraud-signals",
  name: "One payment against the 500 ms budget",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// The cast is safe: there are always three phases.
export const trace: Trace = {
  ...base,
  phases: PHASES as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: STEPS[i][2] })) as Trace["steps"],
};
