// One night of the platform and a release whose defect passes the tests (content/claims/g15.md, claim 25 and practice 2). A
// simulation of the sheet's arithmetic: every time comes from the stated assumptions, nothing is run. The ready frame is "nothing yet".
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export const BOXES = [
  { id: "build", title: "Nightly build" },
  { id: "gold", title: "Gold tables" },
  { id: "readers", title: "Readers" },
  { id: "clock", title: "Clock against the 8 hour objective" },
] as const;
export type Box = (typeof BOXES)[number]["id"];
export type Frame = Record<Box, string>;

export const VARIANTS = [
  { value: "passes", label: "Tests pass" },
  { value: "stops", label: "Range test stops it" },
] as const;
export type Variant = (typeof VARIANTS)[number]["value"];

const blank: Frame = { build: "-", gold: "-", readers: "-", clock: "-" };

const released: Frame = {
  build: "r41 applied: new objects first, model code second; the release id row says r41",
  gold: "yesterday's fares, correct",
  readers: "read yesterday's gold",
  clock: "no write yet",
};

// A value is at most 100 characters: three lines in a box at 390 px, with the box height fixed (stage.tsx).
const STEPS: Record<Variant, readonly Frame[]> = {
  passes: [
    released,
    { build: "r41's models build beside the live tables; the existing tests run", gold: "still yesterday's fares", readers: "still read yesterday's gold", clock: "no write yet; the build takes about 4 h" },
    { build: "tests pass, so the swap runs at 02:10", gold: "today's day published: fares 100 times too high", readers: "nobody has read it yet", clock: "counted from 02:10: 0 h 00 min of 8 h used" },
    { build: "done; nothing has failed", gold: "today's day published: fares 100 times too high", readers: "finance reads fares 100 times too high and does not know", clock: "5 h 50 min of 8 h used" },
    {
      build: "a new commit fixes the model; release r42 rebuilds the affected days from the same input list",
      gold: "the affected days are marked provisional",
      readers: "told that the figures are wrong",
      clock: "6 h 50 min used at 09:00, before the repair starts",
    },
    {
      build: "rebuilt beside the live tables, compared per key, swapped in at 12:00 (3 h, assumed)",
      gold: "corrected fares, published by the swap",
      readers: "read the corrected fares",
      clock: "12:00 is 9 h 50 min after the write: the 8 hour objective is not met",
    },
  ],
  stops: [
    released,
    { build: "r41 builds beside the live tables; the old tests run, plus a fare range and a row count", gold: "still yesterday's fares", readers: "still read yesterday's gold", clock: "no write yet; the build takes about 4 h" },
    { build: "the range test fails: fares are 100 times the limit; the swap does not run", gold: "yesterday's fares, with their date; nothing was written", readers: "still read yesterday's gold", clock: "nothing to restore: no write reached gold" },
    { build: "failed at 02:10; it stays failed until a new release", gold: "yesterday's fares, with their date; nothing was written", readers: "finance reads yesterday's day, marked with its date", clock: "not running: nothing was restored" },
    {
      build: "a new commit fixes the model; release r42 builds the day from the same input list",
      gold: "still yesterday's day",
      readers: "still yesterday's day, marked with its date",
      clock: "not running: nothing was restored",
    },
    { build: "r42 passes the tests; the day is compared per key and the swap runs", gold: "today's day, published by the swap", readers: "read the new day", clock: "no restore, so no recovery time to count" },
  ],
};

const framesOf = (variant: Variant): readonly { frame: Frame; focus: readonly Box[] }[] => {
  const all: readonly Frame[] = [blank, ...STEPS[variant]];
  /** What is on screen at each step; frame 0 is "nothing yet". The focus is the boxes whose text differs from the step before. */
  return all.map((frame, i) => ({ frame, focus: i === 0 ? [] : BOXES.map((b) => b.id).filter((id) => all[i - 1][id] !== frame[id]) }));
};
export const FRAMES: Record<Variant, ReturnType<typeof framesOf>> = { passes: framesOf("passes"), stops: framesOf("stops") };

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3). The same words serve both variants.
const SHEET = [
  ["Released", "Evening. Release r41 is applied to prod: infrastructure first, then the model code.", "release"],
  ["Build", "Night. Release r41's models build beside the live tables on a Small warehouse.", "night"],
  ["Swap", "02:10. The tests decide: a pass publishes the wrong fares, the range test stops the swap.", "night"],
  ["Finance", "08:00. Finance reads what gold holds: wrong fares, or yesterday's day with its date.", "night"],
  ["Fix", "The defect is found; the fix is a new commit, a new release and a rebuild.", "repair"],
  ["Settled", "Settled: the wrong fares stood 9 h 50 min, or never showed; the swap publishes the day.", "repair"],
] as const;

export const CAPTIONS = SHEET.map(([, text]) => text);

const PHASES = [
  { id: "release", label: "Release" },
  { id: "night", label: "Night" },
  { id: "repair", label: "Repair" },
];

const scene: Scene = {
  id: "data-platform-for-new-company",
  name: "A release and the night it runs",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...SHEET.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// The cast is safe: there are always three phases.
export const trace: Trace = {
  ...base,
  phases: PHASES as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: SHEET[i][2] })) as Trace["steps"],
};
