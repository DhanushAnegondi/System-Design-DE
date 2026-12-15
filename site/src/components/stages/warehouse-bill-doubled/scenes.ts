// G8: the readings of the incident and the stage that walks it (content/claims/g8.md). Every reading is typed by hand for
// whole UTC days, 11 and 29 November, and the stage labels them simulated. Every other figure is arithmetic from them.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export const fmt = (n: number) => n.toLocaleString("en-US");
/** Credits to one decimal; the sums of tenths carry float noise, so round before showing. */
export const r1 = (n: number) => Math.round(n * 10) / 10;
export const credits = (n: number) => r1(n).toFixed(1);
const sum = (xs: readonly number[]) => r1(xs.reduce((a, b) => a + b, 0));

export type Pair = readonly [before: number, after: number];

/** Credits per hour of a standard first-generation warehouse, by size. */
export const RATE = { "X-Small": 1, Small: 2, Medium: 4, Large: 8, "X-Large": 16 } as const;
/** The price per credit is assumed, for arithmetic only. */
export const PRICE = 3;

/** CREDITS_USED_COMPUTE per warehouse and day; no cloud services in this example. */
export const WAREHOUSES: Record<"LOAD_WH" | "TRANSFORM_WH" | "BI_WH", Pair> = { LOAD_WH: [1, 1], TRANSFORM_WH: [12, 40], BI_WH: [14, 14] };
/** Serverless credits per day: auto clustering and a task. */
export const SERVERLESS: Record<string, Pair> = { "auto clustering": [0.5, 0.5], task: [0.5, 0.5] };
/** Attributed credits per query tag on TRANSFORM_WH. The tag is the model's name. */
export const TAGS: readonly (readonly [tag: string, credits: Pair])[] = [
  ["fct_rides", [4, 18]],
  ["fct_payments", [2.5, 10.5]],
  ["fct_station_hours", [1.5, 7.5]],
  ["17 other models", [3.1, 3.1]],
];

const column = (pairs: readonly Pair[], at: 0 | 1) => sum(pairs.map((p) => p[at]));
export const WAREHOUSE_TOTAL: Pair = [column(Object.values(WAREHOUSES), 0), column(Object.values(WAREHOUSES), 1)];
export const SERVERLESS_TOTAL: Pair = [column(Object.values(SERVERLESS), 0), column(Object.values(SERVERLESS), 1)];
export const TOTAL: Pair = [r1(WAREHOUSE_TOTAL[0] + SERVERLESS_TOTAL[0]), r1(WAREHOUSE_TOTAL[1] + SERVERLESS_TOTAL[1])];
export const ATTRIBUTED: Pair = [column(TAGS.map(([, p]) => p), 0), column(TAGS.map(([, p]) => p), 1)];
export const IDLE: Pair = [r1(WAREHOUSES.TRANSFORM_WH[0] - ATTRIBUTED[0]), r1(WAREHOUSES.TRANSFORM_WH[1] - ATTRIBUTED[1])];
const LARGE = RATE.Large;
export const HOURS: Pair = [WAREHOUSES.TRANSFORM_WH[0] / LARGE, WAREHOUSES.TRANSFORM_WH[1] / LARGE];
export const RISE = r1(TOTAL[1] - TOTAL[0]);
/** The rise of each of the three models, and of all three. */
export const TAG_RISE = TAGS.slice(0, 3).map(([tag, [a, b]]) => [tag, r1(b - a)] as const);
/** Baseline hours of the three big models together, and their hours as full rebuilds. */
export const THREE_BEFORE = sum(TAGS.slice(0, 3).map(([, p]) => p[0]));
export const THREE_AFTER = sum(TAGS.slice(0, 3).map(([, p]) => p[1]));

/** 12 to 30 November; the 30th is a partial day at 09:00, so only November's total counts it. */
export const DAYS_OF_RISE = 19;
/** 12 to 29 November, the whole days the views can judge: the page never compares a partial day. */
export const WHOLE_DAYS = DAYS_OF_RISE - 1;
export const EXTRA = RISE * WHOLE_DAYS;
export const EXTRA_COST = EXTRA * PRICE;
export const NOVEMBER = 11 * TOTAL[0] + DAYS_OF_RISE * TOTAL[1];
export const NOVEMBER_BASELINE = 30 * TOTAL[0];
export const NOVEMBER_MORE = Math.round((100 * (NOVEMBER - NOVEMBER_BASELINE)) / NOVEMBER_BASELINE);
export const SAVED_MONTH = NOVEMBER_BASELINE;

/** A pass band: within 10% of the baseline, trimmed of float noise. */
const trim = (n: number) => String(Number(n.toFixed(2)));
export const band = (baseline: number) => `${trim(baseline * 0.9)} to ${trim(baseline * 1.1)}`;

export const BOXES = [
  { id: "bill", title: "Daily credits, whole days" },
  { id: "hold", title: "Hold" },
  { id: "look", title: "Readings, 11 and 29 November" },
  { id: "cause", title: "Cause, in the order checked" },
  { id: "repair", title: "Repair, in order" },
  { id: "proof", title: "Proof, per warehouse and model" },
] as const;
export type Box = (typeof BOXES)[number]["id"];

export type Frame = {
  rows: Record<Box, readonly (readonly [string, string])[]>;
  focus: readonly Box[];
};

const none = "-";
const blank: Frame["rows"] = {
  bill: [["11 November", none], ["29 November", none], ["two nights after repair", none]],
  hold: [["monitors", none], ["suspended", none], ["serverless", none], ["sizes and command", none]],
  look: [["service", none], ["warehouse", none], ["rate and idle", none], ["hours", none], ["query tags", none]],
  cause: [["hours", none], ["rate", none], ["clusters", none], ["idle", none], ["serverless", none], ["price or plan", none]],
  repair: [["1. model setting", none], ["2. job command", none], ["a later rebuild", none]],
  proof: [["TRANSFORM_WH hours", none], ["fct_rides credits", none], ["rows per day", none], ["forecast", none]],
};

const symptom: Frame["rows"] = { ...blank, bill: [["11 November", credits(TOTAL[0])], ["29 November", credits(TOTAL[1])], ["two nights after repair", none]] };
const held: Frame["rows"] = { ...symptom, hold: [["monitors", "Notify, Daily"], ["suspended", "nothing"], ["serverless", "a budget"], ["sizes and command", "frozen"]] };
const looked: Frame["rows"] = {
  ...held,
  look: [
    ["service", "warehouses, not serverless"],
    ["warehouse", `TRANSFORM_WH ${credits(WAREHOUSES.TRANSFORM_WH[0])} to ${credits(WAREHOUSES.TRANSFORM_WH[1])}`],
    ["rate and idle", `Large, Gen1; ${credits(IDLE[0])} and ${credits(IDLE[1])}`],
    ["hours", `${credits(HOURS[0])} to ${credits(HOURS[1])}, ${credits(HOURS[1] - HOURS[0])} more`],
    ["query tags", `three models, +${credits(RISE)}`],
  ],
};
const found: Frame["rows"] = {
  ...looked,
  cause: [["hours", "found, full rebuilds"], ["rate", "ruled out"], ["clusters", "ruled out"], ["idle", "ruled out"], ["serverless", "ruled out"], ["price or plan", "ruled out"]],
};
const repaired: Frame["rows"] = {
  ...found,
  repair: [["1. model setting", "a variable, false"], ["2. job command", "flag removed"], ["a later rebuild", "one named job"]],
};
const proved: Frame["rows"] = {
  ...repaired,
  bill: [["11 November", credits(TOTAL[0])], ["29 November", credits(TOTAL[1])], ["two nights after repair", `${credits(TOTAL[0])} and ${credits(TOTAL[0])}`]],
  proof: [
    ["TRANSFORM_WH hours", `${credits(HOURS[0])}, band ${band(HOURS[0])}`],
    ["fct_rides credits", `${credits(TAGS[0][1][0])}, band ${band(TAGS[0][1][0])}`],
    ["rows per day", "match the source at each grain"],
    ["forecast", "no longer provisional"],
  ],
};

/** What is on screen at each step; frame 0 is "nothing has happened yet". Each focus is the boxes that change. */
export const FRAMES: readonly Frame[] = [
  { rows: blank, focus: [] },
  { rows: symptom, focus: ["bill"] },
  { rows: held, focus: ["hold"] },
  { rows: looked, focus: ["look"] },
  { rows: found, focus: ["cause"] },
  { rows: repaired, focus: ["repair"] },
  { rows: proved, focus: ["bill", "proof"] },
];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Symptom", `Daily credits rose from ${credits(TOTAL[0])} on 11 November to ${credits(TOTAL[1])} on 29 November.`],
  ["Hold", "Monitors on Notify, nothing suspended, sizes and the job command frozen."],
  ["Look", `Only TRANSFORM_WH moved, at the same rate: ${credits(HOURS[0])} hours became ${credits(HOURS[1])}.`],
  ["Cause", `Three models rebuilt in full explain all ${credits(RISE)} extra credits: a flag in the command.`],
  ["Repair", "Set the model setting first, then remove the flag; either alone prevents a repeat."],
  ["Proof", "Two nights back at the baseline, and each model inside its band."],
] as const;

const PHASES = [
  { id: "hold", label: "Hold" },
  { id: "find", label: "Find" },
  { id: "repair", label: "Repair" },
];
const phaseOf = (i: number) => PHASES[Math.floor(i / 2)].id;

const scene: Scene = {
  id: "warehouse-bill-doubled",
  name: "TRANSFORM_WH, 11 to 29 November",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// The cast is safe: there are always three phases.
export const trace: Trace = {
  ...base,
  phases: PHASES as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
