// One hour at peak under three keys (content/claims/c1b.md). Arithmetic from the assumptions; no hashing is drawn,
// so the station's partition is put first. No key assumes the producer's moving choice evens out over time.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export const RATE = 10_000;
export const PARTITIONS = 24;
export const PER_CONSUMER = 1_000;
export const HOT_SHARE = 0.3;
export const HOUR = 3_600;

export type Key = "ride" | "station" | "none";

export const KEYS: Record<Key, { label: string; order: string; assuming: string }> = {
  ride: { label: "Ride id", order: "kept per ride", assuming: "ride ids spread events evenly" },
  station: { label: "Station id", order: "kept per station, not promised per ride", assuming: "S1 sends 30% and the rest spreads evenly over all 24" },
  none: { label: "No key", order: "not promised per ride", assuming: "the producer's choice evens out over time" },
};

/** Events a second that each partition receives. */
export function loads(key: Key): number[] {
  const rest = (key === "station" ? RATE * (1 - HOT_SHARE) : RATE) / PARTITIONS;
  return Array.from({ length: PARTITIONS }, (_, i) => rest + (key === "station" && i === 0 ? RATE * HOT_SHARE : 0));
}

/** Events still unread on one partition after an hour, with one consumer on it and no backlog at the start. */
export const unreadAfterHour = (rate: number) => Math.max(0, rate - PER_CONSUMER) * HOUR;

export const n = (value: number) => Math.round(value).toLocaleString("en-US");

const STEPS = [
  { phase: "arrive", title: "Events arrive", text: "Each bar is one partition. Its height is the events a second it receives, on average." },
  { phase: "limit", title: "One consumer each", text: "The line is 1,000 events a second, all that the one consumer on a partition can handle." },
  { phase: "hour", title: "One hour later", text: "A bar above the line leaves events unread every second. Switch the key and compare the pile." },
] as const;

const scene: Scene = {
  id: "kafka-partition-sizing",
  name: "One hour at peak",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s) => ({ id: s.phase, title: s.title, text: s.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "arrive", label: "Events arrive" },
    { id: "limit", label: "The limit" },
    { id: "hour", label: "One hour on" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: STEPS[i].phase })) as typeof base.steps,
};
