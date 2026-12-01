// One migration from the batch of 8 March to a rollback, in eight steps of content/claims/j2.md (claims 2, 5, 10, 16, 18, 20, 21). A
// simulation: every figure is arithmetic from the sheet's assumed inputs, nothing is run. The ready frame is "nothing yet".
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export const BOXES = [
  { id: "batch", title: "Input" },
  { id: "old", title: "Old side" },
  { id: "new", title: "New side" },
  { id: "compare", title: "Compare" },
  { id: "readers", title: "Dashboards" },
] as const;
export type Box = (typeof BOXES)[number]["id"];
export type Frame = Record<Box, string>;

export const VARIANTS = [
  { value: "design", label: "Our design" },
  { value: "cold", label: "Cold old side" },
  { value: "source", label: "Source reads" },
] as const;
export type Variant = (typeof VARIANTS)[number]["value"];

const blank: Frame = { batch: "-", old: "-", new: "-", compare: "-", readers: "-" };

/** What each box says at each step. A value is at most 100 characters: three lines at 390 px, with the box height fixed (stage.tsx). */
function steps(variant: Variant): readonly Frame[] {
  const source = variant === "source";
  const cold = variant === "cold";
  const rows: Partial<Frame>[] = [
    {
      batch: source ? "no shared batch: each side reads the shop's database itself, at its own time" : "b-0308 closed at 00:30 on 9 March: 24 hourly files, manifest last; both sides read it",
      readers: "the pointer says postgres: dashboards read the old side",
      ...(cold ? { old: "will be stopped 40 nights after the cutover, with a dump kept" } : {}),
    },
    {
      old: source ? "reads the source at 01:00 and sees the refund: (3 Mar, north) 41,305,300 cents" : "rebuilds 1 to 8 March: the refund of A-100234 makes (3 Mar, north) 41,305,300 cents",
      new: source ? "reads the source at 01:40: one order changed since the old side read it" : "first draft reads 3 batches: the refund row is missing, 41,309,800 cents",
    },
    {
      compare: source
        ? "sums differ on orders that changed between the two reads: a new set each night"
        : "03:00: 24,310 orders on both sides, sums 4,500 cents apart; the keyed diff names A-100234: mismatch",
    },
    {
      new: source ? "to find the fault, every night's differences must first be explained order by order" : "window widened to 8 days: the next build reads 2 to 9 March and applies the refund from b-0308",
      compare: source ? "the fault that matters hides among the changed orders: no day is clean" : "03:00 on 10 March, b-0309: both sides 41,305,300; 3 March is provisional",
    },
    {
      compare: source ? "no day can settle: every window holds a difference nobody has explained" : "03:00 on 11 March, after b-0310, the last batch that can change 3 March: matched",
    },
    {
      readers: source
        ? "the gate does not pass: equality was never shown, so the pointer stays on postgres"
        : "03:10 on 8 April: one guarded UPDATE moves the pointer to snowflake; readers follow within a minute",
      old: source ? "keeps serving: nothing has moved" : cold ? "runs for 40 nights, then is stopped and a dump is kept" : "keeps running every night: warm for 40 nights",
      ...(source
        ? {}
        : {
            batch: "b-0407 closed at 00:30 on 8 April; both sides read it",
            new: "built b-0407 and published it by one swap",
            compare: "03:00 on 8 April, b-0407: 31 March settles as matched; 14 clean nights: the gate holds",
          }),
    },
    {
      compare: source
        ? "a later mismatch cannot be told from the changed-order noise"
        : cold
          ? "night 52: finance reports a number nobody can explain; no compare runs on a stopped old side"
          : "night 20: a mismatch nobody has accepted; the old side is warm on the same batch",
      old: source ? "no evidence for either side" : cold ? "cold: a dump is kept and the side is 12 batches behind" : "warm: its live batch equals the new side's",
    },
    {
      readers: source
        ? "nothing to go back from: the readers never left the old side"
        : cold
          ? "stay on the new side about 21 hours (22.5 if the replay passes 00:30), then one UPDATE"
          : "one UPDATE sets the pointer back to postgres: readers are on the old side within a minute",
      ...(source
        ? {}
        : {
            old: cold ? "restore 3 hours, then replay 12 batches in 18 hours, then compare with the new side" : "serves again; nothing on the new side is reset",
            new: "keeps running and publishing every night",
          }),
    },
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
export const FRAMES: Record<Variant, ReturnType<typeof framesOf>> = { design: framesOf("design"), cold: framesOf("cold"), source: framesOf("source") };

// A caption names the event and is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3). The boxes say what a variant changes.
const STEPS = [
  ["Close", "One night's batch closes at 00:30, and the pointer still says where readers are.", "dual"],
  ["Build", "Each side builds its reporting tables from its input.", "dual"],
  ["Compare", "At 03:00 the compare reads each side once and checks the night.", "dual"],
  ["Follow", "The first mismatch is followed to its cause.", "dual"],
  ["Settle", "A day settles once the last batch that can change it is compared.", "dual"],
  ["Cut over", "Readers move to the new side, if the gate allows it.", "cut"],
  ["Trigger", "A trigger fires: a mismatch nobody has accepted, or a number nobody can explain.", "back"],
  ["Go back", "Readers go back to the old side, if they moved and the old side can take them.", "back"],
] as const;

export const CAPTIONS = STEPS.map(([, text]) => text);

const PHASES = [
  { id: "dual", label: "Dual-run" },
  { id: "cut", label: "Cutover" },
  { id: "back", label: "Rollback" },
];

const scene: Scene = {
  id: "warehouse-migration-cutover",
  name: "One migration, from the batch of 8 March to a rollback",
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
