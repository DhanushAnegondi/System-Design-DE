// Lisbon's app opens on Monday and Tuesday, added to a sketch of 16 registers one at a time. Every value comes
// from the run of our HyperLogLog (capture "small"): the hash bits, register and rank of each open, then the
// registers, estimates and exact counts of each day and of both days merged.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p32.json";

export { capture };

const small = capture.small;
export const M = small.m;
export const P = small.p;
/** The paper's bias constant for 16 registers. */
export const ALPHA = 0.673;
type Add = (typeof small.monday.adds)[number];
type Estimate = typeof small.monday.estimate;

export const whole = (n: number) => Math.round(n);
export const n = (value: number) => value.toLocaleString("en-US");

/** 2^-M summed over the registers, as the estimate uses it. */
export const harmonicSum = (registers: number[]) => registers.reduce((sum, r) => sum + 2 ** -r, 0);

/** Monday's registers after the first `count` opens. */
function mondayAfter(count: number) {
  const registers = Array<number>(M).fill(0);
  for (const add of small.monday.adds.slice(0, count)) registers[add.register] = add.after;
  return registers;
}

// The four opens the walkthrough stops at: the first, a rank of 2, a repeat, a register raised by another rider.
const adds = small.monday.adds;
const seenBefore = (i: number) => adds.slice(0, i).some((a) => a.value === adds[i].value);
const FIRST = 0;
const RANK2 = adds.findIndex((a) => a.rank === 2);
const REPEAT = adds.findIndex((_, i) => seenBefore(i));
const RAISE = adds.findIndex((a, i) => !seenBefore(i) && a.before > 0 && a.rank > a.before);

export type Strip = { label: string; registers: number[] | null; estimate?: Estimate; exact?: number };
export type Moment = {
  /** The open being added, or null once a whole day is in. */
  add: Add | null;
  /** What the top says: the formula lines once there is an estimate to show. */
  head: string;
  sum: string[];
  strips: [Strip, Strip, Strip];
  /** Which strip and register are lit. */
  focus: { strip: number; register?: number };
};

const mon = small.monday;
const tue = small.tuesday;
const both = small.union;
const strips = (m: number[] | null, t: boolean, u: boolean): Moment["strips"] => [
  { label: "Monday", registers: m, ...(m === mon.registers ? { estimate: mon.estimate, exact: mon.exact } : {}) },
  { label: "Tuesday", registers: t ? tue.registers : null, ...(t ? { estimate: tue.estimate, exact: tue.exact } : {}) },
  { label: "Both days, merged", registers: u ? both.registers : null, ...(u ? { estimate: both.estimate, exact: both.exact } : {}) },
];

/** ["0.673 × 16² ÷ 9.00 = 19.1, at most 40", "16 × ln(16 ÷ 5) = 18.6"] for one day's registers. */
export function formula(registers: number[], estimate: Estimate) {
  const raw = `${ALPHA} × ${M}² ÷ ${harmonicSum(registers).toFixed(2)} = ${estimate.raw.toFixed(1)}`;
  return estimate.used === "linear counting"
    ? [`${raw}, at most ${2.5 * M}`, `${estimate.empty} empty: ${M} × ln(${M} ÷ ${estimate.empty}) = ${estimate.estimate.toFixed(1)}`]
    : [`${raw}, over ${2.5 * M}`, `no correction: ${estimate.estimate.toFixed(1)}`];
}

const at = (i: number): Moment => ({ add: adds[i], head: "", sum: [], strips: strips(mondayAfter(i + 1), false, false), focus: { strip: 0, register: adds[i].register } });

export const START: Moment = { add: null, head: `${small.city}, Monday: ${small.monday.opens} opens to add`, sum: [], strips: strips(Array<number>(M).fill(0), false, false), focus: { strip: -1 } };

const first = adds[FIRST];
const two = adds[RANK2];
const again = adds[REPEAT];
const raise = adds[RAISE];
const lap = small.intersection;
const [em, et, eu] = [mon, tue, both].map((d) => whole(d.estimate.estimate));

export const STEPS = [
  {
    phase: "hash",
    title: "Hash the first rider",
    text: `${first.value} hashes to bits that start ${first.hash.slice(0, P)}, so it lands in register ${first.register}. The next bit is ${first.hash[P]}: rank ${first.rank}.`,
    moment: at(FIRST),
  },
  {
    phase: "hash",
    title: "One leading zero is rank 2",
    text: `${two.value} starts ${two.hash.slice(0, P)} then ${two.hash.slice(P, P + 2)}: register ${two.register}, rank ${two.rank}. Half of all hashes give rank 1, a quarter rank 2.`,
    moment: at(RANK2),
  },
  {
    phase: "hash",
    title: "A repeat changes nothing",
    text: `${again.value} opens the app again. Same bits, same register ${again.register}, same rank ${again.rank}, so the sketch stays as it was.`,
    moment: at(REPEAT),
  },
  {
    phase: "hash",
    title: "The larger rank wins",
    text: `${raise.value} also lands in register ${raise.register}, with rank ${raise.rank}. The register held ${raise.before}, so it now holds ${raise.rank}.`,
    moment: at(RAISE),
  },
  {
    phase: "estimate",
    title: "Estimate Monday",
    text: `All ${mon.opens} opens are in and ${mon.estimate.empty} registers are empty, so linear counting gives about ${em} riders. ${mon.exact} is exact.`,
    moment: { add: null, head: "Monday's estimate", sum: formula(mon.registers, mon.estimate), strips: strips(mon.registers, false, false), focus: { strip: 0 } } as Moment,
  },
  {
    phase: "estimate",
    title: "Tuesday gets its own sketch",
    text: `Tuesday's ${tue.opens} opens fill a second sketch: about ${et} riders, where ${tue.exact} is exact.`,
    moment: { add: null, head: "Tuesday's estimate", sum: formula(tue.registers, tue.estimate), strips: strips(mon.registers, true, false), focus: { strip: 1 } } as Moment,
  },
  {
    phase: "merge",
    title: "Merge: the larger rank per register",
    text: `The merged sketch estimates ${eu} riders for both days, where ${both.exact} is exact. Adding the two days' exact counts gives ${small.summed_days}.`,
    moment: { add: null, head: "the merged estimate", sum: formula(both.registers, both.estimate), strips: strips(mon.registers, true, true), focus: { strip: 2 } } as Moment,
  },
  {
    phase: "intersect",
    title: "An overlap from three estimates",
    text: `Riders on both days: ${em} + ${et} − ${eu} = ${lap.estimate}, where ${lap.exact} is exact. Each estimate's error lands in the answer.`,
    moment: { add: null, head: "Monday + Tuesday − both", sum: [`${em} + ${et} − ${eu} = ${lap.estimate}`, `exact: ${lap.exact} riders came both days`], strips: strips(mon.registers, true, true), focus: { strip: -1 } } as Moment,
  },
];

export const scene: Scene = {
  id: "hyperloglog-distinct-counts",
  name: "Two days of app opens in 16 registers",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s, i) => ({ id: `${s.phase}-${i + 1}`, title: s.title, text: s.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "hash", label: "Hash" },
    { id: "estimate", label: "Estimate" },
    { id: "merge", label: "Merge" },
    { id: "intersect", label: "Intersect" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: STEPS[i].phase })) as typeof base.steps,
};
