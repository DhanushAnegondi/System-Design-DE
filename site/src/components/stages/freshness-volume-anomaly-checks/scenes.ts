// One week of loads, judged day by day (content/claims/d5.md, "The stage").
// Every value is read from the DuckDB run in data/freshness-volume-anomaly-checks. Frame 0 is "nothing yet"; the last step
// is the settled week.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/quality/freshness.json";
import type { Trace } from "@/player/types";

export const { week, edge, sql } = capture;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const n = (value: number) => value.toLocaleString("en-US");
/** "2026-11-24" as "24 Nov". */
export const dateOf = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
/** "2026-11-24T02:10:00" as "24 Nov 02:10". */
export const stamp = (iso: string) => `${dateOf(iso)} ${iso.slice(11, 16)}`;
export const weekday = (iso: string) => WEEKDAYS[new Date(`${iso.slice(0, 10)}T00:00:00Z`).getUTCDay()];
/** "2026-11-24" as "Tue 24". */
export const dayLabel = (iso: string) => `${weekday(iso).slice(0, 3)} ${Number(iso.slice(8, 10))}`;

type Run = (typeof week.runs)[number];
const expected = [...week.expected].sort((a, b) => a.data_day.localeCompare(b.data_day));
const dueOf = (day: string) => expected.find((e) => e.data_day === day)!.due_at;

/** One row of the stage for each expected day, with its judgement. A day with no run row is still a row. */
export const ROWS = week.days.map((d) => ({ ...d, due: dueOf(d.data_day) }));
export const runsOf = (day: string): Run[] => week.runs.filter((r) => r.data_day === day);

type Frame = { listed: boolean; judged: number; focus: number };
/** What is on screen at each step: whether the six expectations are written, how many days are judged, the day in focus. */
export const FRAMES: readonly Frame[] = [
  { listed: false, judged: 0, focus: -1 },
  { listed: true, judged: 0, focus: -1 },
  ...ROWS.map((_, i) => ({ listed: true, judged: i + 1, focus: i })),
];

const [mon, tue, , thu, , sat] = ROWS;
const due = week.expected[0].due_at.slice(11, 16);
const hhmm = (iso: string) => iso.slice(11, 16);
const win = (day: (typeof ROWS)[number]) => runsOf(day.data_day).find((r) => r.status === "success")!;

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Six loads are expected", `Each data day is due by ${due} the next morning. Nothing is judged yet.`],
  ["Monday: on time", `Attempt 1 failed. Attempt 2 finished ${hhmm(win(mon).finished_at)} with ${n(mon.rides!)} rides, the usual ${n(mon.usual)}.`],
  ["Tuesday: short", `${n(tue.rides!)} rides against a usual ${n(tue.usual)}. The limit is ${n(0.8 * tue.usual)}, so volume is short.`],
  ["Wednesday: missing", "The run table has no row for this day. Because it was expected, it is missing, not 0."],
  ["Thursday: late", `All ${n(thu.rides!)} rides, but they finished at ${hhmm(win(thu).finished_at)}, after ${due}. Late, volume ok.`],
  ["Friday: short", "The run succeeded with 0 rides. That 0 is measured, so volume is short."],
  ["Saturday: ok", `${n(sat.rides!)} rides against a usual ${n(sat.usual)}. An average of the last 7 days would flag it.`],
] as const;

const scene: Scene = {
  id: "freshness-volume-anomaly-checks",
  name: "One week of loads, judged day by day",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i === 0 ? "expect" : "judge");
export const trace: Trace = {
  ...base,
  phases: [{ id: "expect", label: "Expectations" }, { id: "judge", label: "Six days judged" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
