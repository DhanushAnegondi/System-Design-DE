// One record through the three hops and back along its trace (content/claims/f2.md, claims 11 and 18, practice 1 and 4).
// Nothing here is a run: the counts come from rules.ts, the versions and the 20% limit are the example we state.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { BRONZE, checkDay, held, percent, usd } from "./rules";

export type Frame = { raw: string; bronze: string; silver: string; gate: string; gold: string; trace: string };

const BRONZE_VERSION = 12;
const SILVER_VERSION = 8;
const INPUT_VERSION = 1;
const RULE_VERSION = 1;
/** The sample has 7 rows, so one bad row is 14%: the sample's limit is 20%, not the 2% of a full day. */
const SAMPLE_LIMIT = 20;

const day = checkDay(BRONZE);
const revenue = usd(day.valid.reduce((sum, r) => sum + r.cents, 0));
const files = ["part-0001.json", "part-0002.json"] as const;
const share = percent(day.quarantined.length, BRONZE.length);
if (held(day.quarantined.length, BRONZE.length, SAMPLE_LIMIT)) throw new Error("the sample day must pass its own gate");
const r4 = day.valid.find((r) => r.id === "r4")!;

/** What is on screen at each step; frame 0 is the ready state. */
export const FRAMES: readonly Frame[] = (() => {
  const ready: Frame = { raw: "none yet", bronze: "nothing for 8 March", silver: "nothing for 8 March", gate: "no record", gold: "8 March: not loaded", trace: "not started" };
  const landed: Frame = { ...ready, raw: `${files.map((f) => `${f} ${BRONZE.filter((r) => r.file === f).length} rows`).join(", ")}, file list marked complete` };
  const loaded: Frame = { ...landed, bronze: `${BRONZE.length} rows as they arrived, each with its file path (version ${BRONZE_VERSION})` };
  const checked: Frame = {
    ...loaded,
    silver: `version ${SILVER_VERSION}: ${day.valid.length} valid, ${day.quarantined.length} quarantined (${day.quarantined[0].row.id}, ${day.quarantined[0].reason}), ${day.duplicates} duplicate merged`,
  };
  const gated: Frame = { ...checked, gate: `8 March, silver version ${SILVER_VERSION}: passed, ${day.quarantined.length} of ${BRONZE.length} quarantined (${share}%), limit ${SAMPLE_LIMIT}% for this sample` };
  const building: Frame = { ...gated, gold: `building from silver version ${SILVER_VERSION}: ${day.valid.length} rides, ${revenue}, counts agree` };
  const published: Frame = { ...building, gold: `${day.valid.length} rides, ${revenue}, final: silver version ${SILVER_VERSION}, input version ${INPUT_VERSION}, rule version ${RULE_VERSION}` };
  const asked: Frame = { ...published, trace: `gold's 8 March row names silver version ${SILVER_VERSION}, input version ${INPUT_VERSION}, rule version ${RULE_VERSION}` };
  const filtered: Frame = { ...asked, trace: `silver at those versions: ${day.valid[0].id} to ${day.valid.at(-1)!.id}, each with its file path` };
  const opened: Frame = {
    ...filtered,
    trace: `${r4.id} is in ${r4.file}: raw record ${usd(r4.cents)}. Quarantine view: ${day.quarantined[0].row.id}, ${day.quarantined[0].reason}. ${BRONZE.length} = ${day.valid.length} + ${day.quarantined.length} + ${day.duplicates}`,
  };
  return [ready, landed, loaded, checked, gated, building, published, asked, filtered, opened];
})();

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Two files land", "Two files hold 7 ride rows for 8 March: 3 in part-0001, 4 in part-0002."],
  ["Bronze keeps all 7", "Each file reads, so bronze appends its 7 rows as they arrived, with file paths."],
  ["Silver checks each row", "Silver merges r2's two copies and quarantines r6: its fare is below 0."],
  ["The gate passes the day", "One of 7 rows is quarantined, 14%, under this sample's 20% limit: passed."],
  ["Gold checks its row", "From silver version 8: 5 rides, 19.25. Rides, revenue and counts all agree."],
  ["The gold row keeps its way back", "The gold row stores the silver version, input version, rule version and counts."],
  ["Finance asks about r4", "Read gold's row for 8 March: it names the versions it was built from."],
  ["Filter silver by them", "Silver rows for 8 March at those versions: r1 to r5, each with its file path."],
  ["Open the raw file", "r4 sits in part-0002.json, and the raw record there reads 5.00."],
] as const;

const scene: Scene = {
  id: "medallion",
  name: "One ride day through three hops and back",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const PHASES = ["load", "load", "check", "check", "publish", "publish", "trace", "trace", "trace"];
export const trace: Trace = {
  ...base,
  phases: [{ id: "load", label: "Load" }, { id: "check", label: "Check" }, { id: "publish", label: "Publish" }, { id: "trace", label: "Trace" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: PHASES[i] })) as Trace["steps"],
};
