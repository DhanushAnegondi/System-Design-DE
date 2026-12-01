// The captured Kafka and PostgreSQL run (scripts/capture_patterns.py p05): eight records, one step each,
// judged by whichever window the reader picks. Outcomes come from the capture; only the minutes are worked out.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p05.json";

export { capture };

export type Reading = { event_id: string; sensor_id: string; measured_at: string; temperature: number; received_at: string };
export const log = (capture.log as unknown as [number, string, Reading][]).map(([offset, , value]) => ({ offset, ...value }));
export const hhmm = (at: string) => at.slice(11, 16);

export type Window = "1" | "10" | "20";
export type Outcome = [offset: number, event: string, outcome: string];

export const withOutcome = (outcomes: unknown, kind: string) => (outcomes as Outcome[]).filter((o) => o[2] === kind).map((o) => o[0]);

/** Those offsets as the lesson writes them; a nearly full list is said by what it leaves out. */
export function offsets(outcomes: unknown, kind: string) {
  const list = withOutcome(outcomes, kind);
  if (list.length === log.length) return `all ${log.length}`;
  if (list.length === log.length - 1) return `all but ${log.find((r) => !list.includes(r.offset))!.offset}`;
  return list.join(", ") || "none";
}

/** Every ID remembered after the first `count` records: the received time of the last accepted one. */
export function seenAfter(window: Window, count: number) {
  const seen: Record<string, string> = {};
  for (let i = 0; i < count; i++) {
    if (capture.windows[window].outcomes[i][2] === "accepted") seen[log[i].event_id] = log[i].received_at;
  }
  return Object.entries(seen).sort(([a], [b]) => a.localeCompare(b));
}

/** Why the record at this offset got its captured outcome. */
export function verdict(window: Window, offset: number) {
  const outcome = capture.windows[window].outcomes[offset][2] as string;
  const first = seenAfter(window, offset).find(([id]) => id === log[offset].event_id)?.[1];
  if (!first) return `${outcome}: new ID`;
  const apart = `${(Date.parse(log[offset].received_at) - Date.parse(first)) / 60_000} min after ${hhmm(first)}`;
  const then = outcome === "accepted" ? "past the window" : outcome === "repeat" ? "dropped" : "held";
  return `${outcome}: ${apart}, ${then}`;
}

export const scene: Scene = {
  id: "windowed-deduplication",
  name: "Eight records",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...log.map((r) => ({
      id: `offset-${r.offset}`,
      title: `Offset ${r.offset}: ${r.event_id} from ${r.sensor_id}`,
      text: `Received ${hhmm(r.received_at)}, temperature ${r.temperature.toFixed(1)}.`,
      zones: [],
      at: {},
    })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "The log" }] };
