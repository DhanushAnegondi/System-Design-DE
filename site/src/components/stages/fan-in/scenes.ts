// Four zones into one report, read from the simulation of our rules (scripts/capture_patterns.py p18).
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p18.json";

export { capture };

export type Zone = keyof typeof capture.rides;
export const ZONES = Object.keys(capture.rides) as Zone[];
export type Rule = "wait_for_all" | "partial_at_deadline" | "first_one";

/** The moments the walkthrough stops at: before anything, then each step. Times sort as text. */
export const TIMES = ["06:00", capture.arrivals.east, capture.arrivals.south, capture.deadline, capture.arrivals.west];

export const arrivedBy = (time: string) => ZONES.filter((z) => capture.arrivals[z] <= time);

/** "a, b and c" */
export const list = (parts: readonly string[]) => (parts.length < 3 ? parts.join(" and ") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);

/** What the city report holds at `time` under one rule, or null before its first publish. */
export function reportAt(rule: Rule, time: string) {
  const published = capture[rule].filter((p) => p.at <= time).at(-1);
  if (!published) return null;
  const inside = arrivedBy(published.at);
  return { ...published, missing: ZONES.filter((z) => !inside.includes(z)) };
}

export type Moment = { title: string; text: string };

export const MOMENTS: Moment[] = [
  { title: `${TIMES[1]}: east arrives`, text: "The first zone is in, and only one of the three rules publishes already." },
  { title: `${TIMES[2]}: three zones are in`, text: `North came at ${capture.arrivals.north} and south at ${capture.arrivals.south}, so only west is still missing.` },
  { title: `${TIMES[3]}: the report is due`, text: "West is not here, so your rule has to choose: keep waiting, publish a labelled partial number, or stay with the one already sent." },
  { title: `${TIMES[4]}: west arrives`, text: "West is late, but it is here now, and your rule decides whether the report changes." },
];

export const scene: Scene = {
  id: "fan-in",
  name: "Four zones into one report",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One morning, four zones" }] };
