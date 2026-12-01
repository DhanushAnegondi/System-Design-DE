// The six steps on one design: fridge sensors in a grocery chain. Nothing here was run; every number is
// arithmetic from ASSUMED.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export const ASSUMED = { stores: 400, fridgesPerStore: 30, secondsBetweenReadings: 10, bytesPerReading: 200, keptDays: 730 };

export function size(a = ASSUMED) {
  const fridges = a.stores * a.fridgesPerStore;
  const perSecond = fridges / a.secondsBetweenReadings;
  const perDay = perSecond * 86_400;
  const bytesPerDay = perDay * a.bytesPerReading;
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    fridges,
    perSecond,
    perDay,
    gbPerDay: round(bytesPerDay / 1e9),
    tbTwoYears: round((bytesPerDay * a.keptDays) / 1e12),
    lateAfterAnHour: (a.fridgesPerStore * 3600) / a.secondsBetweenReadings,
  };
}

const n = size();
const num = (v: number) => v.toLocaleString("en-US");

/** Seconds of the 2 minute alert deadline, part by part. */
export const BUDGET = [["send reading", 10], ["queue and read", 10], ["warm for 3 readings", 30], ["notify", 20], ["spare", 50]] as const;

export const STEPS = ["Needs", "Flow", "Model", "Storage", "Quality", "Failure"] as const;

/** `at_` is the step the thread points at (null: none); `title_` and `lines` fill the board beside the steps. */
export type MethodFrame = Frame & { at_: number | null; seen: number; zoom?: boolean; title_: string; lines: string[]; token?: string };

const zones = [{ id: "steps", label: "six steps", source: true }, { id: "board", label: "the board" }];
const frame = (id: string, title: string, text: string, more: Pick<MethodFrame, "at_" | "seen" | "title_" | "lines"> & Partial<MethodFrame>): MethodFrame => ({ id, title, text, zones, at: {}, group: "", ...more });

const frames: MethodFrame[] = [
  frame("prompt", "The prompt", "Warn a store when a fridge runs warm, and report temperature excursions each morning.", {
    at_: null, seen: 0, title_: "the prompt", lines: ["warn when a fridge is warm", "report excursions each morning"],
  }),
  frame("needs", "1. Needs and size", "Ask who reads the result and how soon. Then turn the answers into a rate and a volume.", {
    at_: 0, seen: 1, token: "size", title_: "needs and size",
    lines: ["store staff: alert in 2 min", "managers: report by 06:00", `${num(n.fridges)} fridges`, `${num(n.perSecond)} readings a second`, `${n.gbPerDay} GB a day raw`],
  }),
  frame("flow", "2. Flow", "Draw the path from source to reader. Two deadlines this far apart give two paths from one stream.", {
    at_: 1, seen: 2, token: "paths", title_: "flow",
    lines: ["sensors -> stream", "stream -> rule -> alert", "stream -> writer -> table", "stored -> nightly report"],
  }),
  frame("model", "3. Model", "Say what one row is before naming any column. History matters where a rule can change.", {
    at_: 2, seen: 3, token: "grain", title_: "model",
    lines: ["one row: fridge x reading", "facts: temperature, time", "dimensions: fridge, store", "limit changes keep history"],
  }),
  frame("storage", "4. Storage", "Choose layout from the queries. The report reads one day, so the day is the partition.", {
    at_: 3, seen: 4, token: "layout", title_: "storage",
    lines: ["columnar files in a table", "partition by reading day", `${n.tbTwoYears} TB raw in two years`, "last state per fridge apart"],
  }),
  frame("quality", "5. Quality", "Name the check, the number that fails it and what happens then.", {
    at_: 4, seen: 5, token: "checks", title_: "quality",
    lines: ["silent fridge: 3 gaps", "temperature out of range", "readings per store per day", "bad rows go to quarantine"],
  }),
  frame("failure", "6. Failure and reruns", "Break it on purpose: a store loses its link, a job dies halfway, a day must be rebuilt.", {
    at_: 5, seen: 6, token: "rerun", title_: "failure",
    lines: [`1 hour offline: ${num(n.lateAfterAnHour)} late`, "key on fridge and time", "rerun replaces one day", "old alerts are not resent"],
  }),
  frame("wide", "Wide pass done", "Every step has an answer, none in depth. Show the whole sketch and ask where to go deeper.", {
    at_: null, seen: 6, title_: "the whole sketch",
    lines: ["2 readers, 2 deadlines", "1 stream, 2 paths", "1 row per reading", "day partitions", "3 checks, quarantine", "reruns do not duplicate"],
  }),
  frame("zoom-flow", "Zoom: the alert path", "The interviewer picks the 2 minute alert. Spend the detail here, with the time split into parts.", {
    at_: 1, seen: 6, zoom: true, token: "alert", title_: "zoom: alert within 2 min",
    lines: BUDGET.map(([part, s]) => `${`${part}:`.padEnd(21)}${s} s`),
  }),
  frame("zoom-failure", "Zoom: late readings", "Assume the store buffers while offline and sends the hour on reconnect. Say what each path does with it.", {
    at_: 5, seen: 6, zoom: true, token: "late", title_: "zoom: an hour arrives late",
    lines: ["judge by reading time", "no alert for the past", "upsert into its own day", "same key: no second row", "rebuild report from full day"],
  }),
  frame("push", "A constraint changes", "Ten times the fridges. Go back to the first step, redo the arithmetic and name what breaks first.", {
    at_: 0, seen: 6, token: "10x", title_: "10x the fridges",
    lines: [`${num(n.perSecond * 10)} readings a second`, `${Math.round(n.gbPerDay * 10)} GB a day raw`, "add partitions and workers", "test state size per fridge", "the report window shrinks"],
  }),
];

export const scene: Scene & { frames: MethodFrame[] } = {
  id: "interview-method",
  name: "Wide first, then zoom",
  note: "",
  items: [],
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Method" }] };
