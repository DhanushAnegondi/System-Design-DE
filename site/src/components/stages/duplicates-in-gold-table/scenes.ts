// The incident in order: symptom, hold, look, cause, repair, proof (content/claims/g2.md, PQ-10).
// Every count is read from the DuckDB run in data/duplicates-in-gold-table; the hold is our protocol, drawn not run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/quality/duplicates.json";
import type { Trace } from "@/player/types";

export const { before, after, repair, proof, sql } = capture;

const count = (n: number) => n.toLocaleString("en-US");
const total = (rows: readonly { silver: number; gold: number }[], side: "silver" | "gold") => rows.reduce((sum, r) => sum + r[side], 0);

/** Ride ids with more than one gold row, and what the repair deleted and inserted. */
export const BAD_KEYS = before.first_look.filter((r) => r.step === "gold_rides").length;
export const DELETED = repair.deleted;
export const INSERTED = repair.bad_rebuilt_distinct[1];
export const CENTS = { wrong: total(before.cents_per_day, "gold"), right: total(before.cents_per_day, "silver") };
const cents = (n: number) => `${count(n)} cents`;

export const BOXES = [
  { id: "revenue", title: "Revenue, 10 to 12 November" },
  { id: "hold", title: "Writers and days" },
  { id: "copies", title: "Copies of one key" },
  { id: "cause", title: "Cause, by ranked check" },
  { id: "gold", title: "Gold table" },
] as const;
export type Box = (typeof BOXES)[number]["id"];

export type Frame = {
  rows: Record<Box, readonly (readonly [string, string])[]>;
  focus: readonly Box[];
};

const none = "-";
const blank: Frame["rows"] = {
  revenue: [["gold", none], ["silver", none]],
  hold: [["task graph", "running"], ["10 to 12 Nov", "published"]],
  copies: [["silver_rides r103", none], ["stations s7", none], ["gold_rides r103", none]],
  cause: [["join fan-out", none], ["silver doubled", none], ["second writer", none], ["raw file twice", none]],
  gold: [["bad keys", none], ["rows", none]],
};
const rows = (change: Partial<Frame["rows"]>): Frame["rows"] => ({ ...blank, ...change });

const wrong = cents(CENTS.wrong);
const right = cents(CENTS.right);
const held = rows({ hold: [["task graph", "suspended"], ["10 to 12 Nov", "provisional"]] });
const looked = rows({ ...held, copies: [["silver_rides r103", "1 row"], ["stations s7", "2 rows"], ["gold_rides r103", "2 rows"]], gold: [["bad keys", String(BAD_KEYS)], ["rows", String(before.rows.gold_rides)]] });
const found = rows({ ...looked, cause: [["join fan-out", "found"], ["silver doubled", "ruled out"], ["second writer", "ruled out"], ["raw file twice", "ruled out"]] });
const fixed = rows({ ...found, revenue: [["gold", right], ["silver", none]], copies: [["silver_rides r103", "1 row"], ["stations s7", "1 row"], ["gold_rides r103", "1 row"]], gold: [["bad keys", "0"], ["rows", String(after.rows.gold_rides)]] });

/** What is on screen at each step; frame 0 is "nothing has happened yet". */
export const FRAMES: readonly Frame[] = [
  { rows: blank, focus: [] },
  { rows: rows({ revenue: [["gold", wrong], ["silver", none]] }), focus: ["revenue"] },
  { rows: { ...held, revenue: [["gold", wrong], ["silver", none]] }, focus: ["hold"] },
  { rows: { ...looked, revenue: [["gold", wrong], ["silver", none]] }, focus: ["copies", "gold"] },
  { rows: { ...found, revenue: [["gold", wrong], ["silver", none]] }, focus: ["cause"] },
  { rows: fixed, focus: ["copies", "revenue", "gold"] },
  // Provisional stays until the tables built from gold are rebuilt (content/claims/g2.md), which the stage does not show.
  { rows: { ...fixed, hold: [["task graph", "resumed"], ["10 to 12 Nov", "provisional"]], revenue: [["gold", right], ["silver", right]] }, focus: ["revenue", "hold"] },
];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Symptom", `Finance reports revenue for 10 to 12 November is too high: gold reads ${wrong}.`],
  ["Hold", "Suspend the task graph and mark the three days provisional before any diagnosis."],
  ["Look", `Count copies per key: r103 has 1 row in silver, 2 in gold, and s7 has 2 in stations.`],
  ["Cause", "Two rows for s7 give every ride at s7 two rows, so the join fans out."],
  ["Repair", `Fix the stations row, then rebuild ${BAD_KEYS} bad keys: delete ${DELETED} rows, insert ${INSERTED}.`],
  ["Proof", `After one resumed run each ride has one row, and gold equals silver at ${right}.`],
] as const;

const PHASES = [
  { id: "hold", label: "Hold" },
  { id: "find", label: "Find" },
  { id: "repair", label: "Repair" },
];
const phaseOf = (i: number) => PHASES[Math.floor(i / 2)].id;

const scene: Scene = {
  id: "duplicates-in-gold-table",
  name: "Ride r103, 10 to 12 November",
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
