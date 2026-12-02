// Ride r9 through the loader, the stream and the task, with a resend (content/claims/f3.md, claims 3, 4, 5 and 7).
// Nothing here is a run: the three change rows are hand-built, and every table value comes from applyRun in rules.ts.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { applyRun, type Change, type Tables } from "./rules";

export type Frame = { log: string; stream: string; current: string; history: string; control: string };

const KEY = "r9";
const insert: Change = { key: KEY, op: "insert", position: 100 };
const update: Change = { key: KEY, op: "update", position: 120, fare: "4.00" };
const remove: Change = { key: KEY, op: "delete", position: 140 };

const say = ({ op, position, fare }: Change, again = false) => `${op} at ${position}${fare && !again ? ` (fare ${fare})` : ""}${again ? " again" : ""}`;
const rows = (n: number) => (n === 1 ? "1 row waiting" : `${n} rows waiting`);
const IDLE = "empty, offset moved";

const tablesFrame = ({ current, history, applied }: Tables) => {
  const row = current[KEY];
  return {
    current: !row ? `no row for ${KEY}` : row.deleted ? `${KEY} tombstone, position ${row.position}` : `${KEY} live${row.fare ? `, fare ${row.fare}` : ""}, position ${row.position}`,
    history: history.length ? history.map((id) => `(${id.replace("@", ", ")})`).join(", ") : "no rows",
    control: `live, applied to position ${applied}`,
  };
};

/** What is on screen at each step; frame 0 is the ready state. */
export const FRAMES: readonly Frame[] = (() => {
  const t0: Tables = { current: {}, history: [], applied: 90 };
  const t1 = applyRun(t0, [insert, update]);
  const t2 = applyRun(t1, [remove]);
  const t3 = applyRun(t2, [update, remove]);
  const log2 = `${say(insert)}, ${say(update)}`;
  const log3 = `${log2}, ${say(remove)}`;
  const log5 = `${log3}, ${say(update, true)}, ${say(remove, true)}`;
  return [
    { log: "empty", stream: "nothing waiting", ...tablesFrame(t0) },
    { log: log2, stream: rows(2), ...tablesFrame(t0) },
    { log: log2, stream: IDLE, ...tablesFrame(t1) },
    { log: log3, stream: IDLE, ...tablesFrame(t2) },
    { log: log5, stream: rows(2), ...tablesFrame(t2) },
    { log: log5, stream: IDLE, ...tablesFrame(t3) },
  ];
})();

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Land the first changes", "The loader appends r9's insert and its fare update, and nothing is applied yet."],
  ["Run 1 applies them", "Run 1 applies both in one transaction, and the offset moves on commit."],
  ["Delete and run 2", "The delete lands and run 2 writes a tombstone that keeps position 140."],
  ["A resend lands", "After a crash the loader sends positions 120 and 140 again, and both are appended."],
  ["Run 3 changes nothing", "Neither resent row is above 140, so the tables stay as they were."],
] as const;

const scene: Scene = {
  id: "cdc-to-lakehouse",
  name: "A ride through the loader, the stream and the task",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const PHASES = ["land", "apply", "apply", "resend", "resend"];
export const trace: Trace = {
  ...base,
  phases: [{ id: "land", label: "Land" }, { id: "apply", label: "Apply" }, { id: "resend", label: "Resend" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: PHASES[i] })) as Trace["steps"],
};
