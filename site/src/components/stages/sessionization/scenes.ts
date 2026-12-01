// Rider u1's visits, read from the PostgreSQL run (scripts/capture_patterns.py p15, sql/patterns/p15/).
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p15.json";

export { capture };

export type Visit = { start: string; end: string; events: number };
/** The rows of one rider in a captured list of [rider, start, end, events]. */
export const visitsOf = (rows: (string | number)[][], rider: string): Visit[] =>
  rows.filter((r) => r[0] === rider).map((r) => ({ start: String(r[1]), end: String(r[2]), events: Number(r[3]) }));

export const BEFORE = visitsOf(capture.s1.sessions, "u1");
export const AFTER = visitsOf(capture.s2.sessions, "u1");
export const UPSERT = visitsOf(capture.s3.sessions, "u1");

/** "09:13" as minutes after midnight. */
export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** u1's events in time order. The late one is the one no first-batch visit covers. */
export const EVENTS = capture.three_steps
  .filter((r) => r[0] === "u1")
  .map((r) => ({
    id: String(r[1]),
    time: String(r[2]),
    previous: r[3] === null ? null : String(r[3]),
    starts: Number(r[4]),
    visit: Number(r[5]),
    late: !BEFORE.some((v) => minutes(String(r[2])) >= minutes(v.start) && minutes(String(r[2])) <= minutes(v.end)),
  }));
export const LATE = EVENTS.find((e) => e.late)!;

export type Moment = { title: string; text: string };

export const MOMENTS: Moment[] = [
  { title: "Two visits so far", text: "From 09:04 to 09:22 is 18 quiet minutes, so our rule starts a second visit." },
  { title: "A late event arrives", text: `${LATE.id} happened at ${LATE.time} but reaches us last. The two visits we wrote are now out of date.` },
  { title: "Two visits become one", text: `9 minutes before it and 9 after it, so no quiet gap reaches 10: one visit of ${AFTER[0].events} events.` },
];

export const scene: Scene = {
  id: "sessionization",
  name: "A late event joins two visits",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One rider on a time line" }] };
