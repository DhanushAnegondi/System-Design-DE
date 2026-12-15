// November of the seeded music app, one trap at a time (content/claims/g19.md). Every figure is read from the
// DuckDB run in data/product-analytics-model/capture.json; the step only places the wrong answer beside the right one.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/modeling/product-analytics.json";
import type { Trace } from "@/player/types";

export const count = (n: number) => n.toLocaleString("en-US");
/** A share in percent with its one decimal, as the run rounded it. */
export const rate = (n: number) => `${n.toFixed(1)}%`;

const { counts, plays, day, bridge, late, month, retention } = capture;
const premium = (model: string) => capture.by_plan.find((r) => r.model === model && r.plan === "premium")!;
export const REPEATS = counts.raw_rows - counts.events;
export const MISSED = late.streams - late.with_two_day_rebuild;

export const BOXES = [
  { id: "input", title: "What arrives" },
  { id: "model", title: "Model step" },
  { id: "wrong", title: "Tempting answer" },
  { id: "right", title: "Model's answer" },
] as const;
export type Box = (typeof BOXES)[number]["id"];
export type Frame = { rows: Record<Box, readonly (readonly [string, string])[]>; focus: readonly Box[] };

const none = "-";
const NAMES: Record<Box, readonly [string, string]> = { input: ["what", "count"], model: ["step", "rule"], wrong: ["query", "result"], right: ["query", "result"] };
const box = (name: Box, first = none, second = none) => [[NAMES[name][0], first], [NAMES[name][1], second]] as const;
const frame = (input: readonly [string, string], model: readonly [string, string], wrong: readonly [string, string], right: readonly [string, string], focus: readonly Box[]): Frame => ({
  rows: { input: box("input", ...input), model: box("model", ...model), wrong: box("wrong", ...wrong), right: box("right", ...right) },
  focus,
});
const blank: readonly [string, string] = [none, none];
const all: readonly Box[] = ["input", "model", "wrong", "right"];
const change = capture.example_change;
/** An instant as the listener's local day and month, such as "2 Nov". */
export const localDay = (iso: string, zone: string) => new Date(iso).toLocaleDateString("en-GB", { timeZone: zone, day: "numeric", month: "short" });

/** What is on screen at each step; frame 0 is "nothing has arrived yet". Each focus is the boxes that change. */
export const FRAMES: readonly Frame[] = [
  frame(blank, blank, blank, blank, []),
  frame(["November event rows", `${count(counts.raw_rows)}, ${count(REPEATS)} resent`], ["land raw", "append every row"], blank, blank, ["input", "model"]),
  frame(["events", count(counts.events)], ["dedup", "first copy per event_id"], ["count start rows", `${count(counts.starts_raw)} plays`], ["count play_id", `${count(plays.plays)} plays`], all),
  frame(["plays", count(plays.plays)], ["play fact", "stream at 30 s heard"], ["count plays", `${count(plays.plays)} streams`], ["count is_stream", `${count(plays.streams)} streams`], all),
  frame(["day", "19 November"], ["local day", "date of timezone(tz, start_at)"], ["UTC date", `${day.utc} listeners`], ["local date", `${day.local} listeners`], all),
  frame(["credits", "1, 2 or 3 artists a track"], ["bridge", "weights add to 1 a track"], ["rows after the join", count(bridge.summed_over_artists)], ["fact rows or weights", count(bridge.weighted)], all),
  frame([`${change.user_id} upgrade`, `${localDay(change.effective_at, change.home_tz)}, arrives ${localDay(change.received_at, change.home_tz)}`], ["plan versions", "start at effective time"], ["versions by arrival", `${count(premium("arrival").streams)} premium streams`], ["versions by effect", `${count(premium("effective").streams)} premium streams`], all),
  frame(["offline syncs", `up to ${late.longest_wait_days} days late`], ["daily build", "12:00 UTC next day"], ["first build", `${count(late.in_first_build)} streams`], ["every event in", `${count(late.streams)} streams`], all),
  frame(["offline syncs", `up to ${late.longest_wait_days} days late`], ["rebuild", "local days the batch touches"], ["two more days", `${count(late.with_two_day_rebuild)} streams`], ["days touched", `${count(late.streams)} streams`], ["model", "wrong", "right"]),
  frame(["listener-days", count(month.active_user_days)], ["snapshot", "one row a listener a day"], ["sum of daily counts", count(month.summed_dau)], ["distinct in November", `${count(month.mau)} listeners`], all),
  frame(["signups 1 to 23 Nov", `${retention.right.cohort} listeners`], ["cohort", "signup day, home zone"], ["first November day", `${rate(retention.wrong.rate)} of ${retention.wrong.cohort}`], ["signup day", `${rate(retention.right.rate)} of ${retention.right.cohort}`], all),
];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Land", `November's plays send ${count(counts.raw_rows)} event rows; ${count(REPEATS)} of them are resends.`],
  ["Dedup", `Keep the first copy of each event_id: ${count(counts.events)} events in ${count(plays.plays)} plays.`],
  ["Stream", `${count(plays.streams)} plays reach 30 seconds and count as streams.`],
  ["Day", `19 November has ${day.local} active listeners by local day, ${day.utc} by UTC day.`],
  ["Bridge", `Streams joined to artist credits add to ${count(bridge.summed_over_artists)}; the fact holds ${count(bridge.streams)}.`],
  ["Plan", `Plan versions keyed by arrival put ${capture.repointed} November plays on the old plan.`],
  ["Late", `The first build of each day holds ${count(late.in_first_build)} of ${count(late.streams)} streams.`],
  ["Rebuild", `Rebuilding two more days still misses ${count(MISSED)} streams; rebuild the days touched.`],
  ["MAU", `November's daily counts add to ${count(month.summed_dau)}; ${month.mau} different listeners streamed.`],
  ["Retain", `D7 retention: ${rate(retention.right.rate)} for new listeners, ${rate(retention.wrong.rate)} if returners count as new.`],
] as const;

const PHASES = [
  { id: "events", label: "Events" },
  { id: "model", label: "Model" },
  { id: "late", label: "Late" },
  { id: "people", label: "People" },
];
const PHASE_OF = ["events", "events", "events", "model", "model", "model", "late", "late", "people", "people"];

const scene: Scene = {
  id: "product-analytics-model",
  name: "November 2026",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// The cast is safe: there are always four phases.
export const trace: Trace = {
  ...base,
  phases: PHASES as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: PHASE_OF[i] })) as Trace["steps"],
};
export const CAPTIONS = STEPS.map(([, text]) => text);
