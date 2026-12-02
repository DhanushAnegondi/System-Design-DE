// The captured PyIceberg run (scripts/capture_patterns.py p06): rows per rule, and five walkthrough steps on
// batch three under "reopen". The order of the steps is ours.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p06.json";

export { capture };
export const DAYS = ["2026-07-01", "2026-07-02", "2026-07-03"];
/** "2026-07-01" as the page writes dates: 07-01. */
export const short = (day: string) => day.slice(5);

/** "readings, highest temperature" of one day in captured [day, readings, max] rows. */
export function shown(daily: unknown, day: string) {
  const row = (daily as [string, number, number][]).find((r) => r[0] === day);
  return row ? `${row[1]}, ${row[2].toFixed(1)}` : "none";
}

export const rawCount = (perDay: unknown, day: string) => (perDay as Record<string, number>)[day] ?? 0;

export type DayFrame = Frame & { raw: unknown; daily: unknown; said?: string };

const [, b2, b3] = capture.rules.reopen.batches;
const between = capture.between_commits;
const again = capture.resend.b3_again;

const frame = (id: string, title: string, text: string, rest: Pick<DayFrame, "raw" | "daily" | "said">): DayFrame => ({ id, title, text, zones: [], at: {}, ...rest });
const before = { raw: b2.raw_per_day, daily: b2.daily };

const frames: DayFrame[] = [
  frame("ready", "", "", before),
  frame("arrive", "A late batch arrives", "Batch B3 carries one new reading for 07-03, old ones for 07-01 and 07-02, and r2 again. Nothing is written yet.", { ...before, said: "r2 is already stored with the same content: skipped" }),
  frame("append", "Commit 1: raw rows", "The new readings are appended to the raw table. A reader now sees the new raw rows next to the old totals.", { raw: between.raw_per_day, daily: between.daily, said: "totals not replaced yet" }),
  frame("replace", "Commit 2: replace the days", "The job takes the days from the whole batch, recomputes them from all their raw readings and replaces those partitions.", { raw: b3.raw_per_day, daily: b3.daily, said: `replaced: ${b3.days.map(short).join(", ")}` }),
  frame("again", "The same batch again", "Every reading id is already stored, so nothing is appended. The days are recomputed and come out the same.", { raw: again.raw_per_day, daily: again.daily, said: "same batch: nothing appended, same totals" }),
];

export const scene: Scene & { frames: DayFrame[] } = {
  id: "late-data-into-closed-partitions",
  name: "Reopen a day",
  note: "",
  items: [],
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Batch three" }] };
