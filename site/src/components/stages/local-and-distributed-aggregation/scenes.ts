// Fifteen rides on three workers, counted per station. From the simulation (scripts/capture_patterns.py p14).
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p14.json";

export { capture };

export const STATIONS = ["A", "B", "C"] as const;
export const WORKERS = Object.values(capture.input).map((rides, i) => ({ name: `worker ${i + 1}`, rides }));

/** One line per station per worker: what crosses when each worker counts first. */
export const SUBTOTALS = capture.local.crossing.map(([partition, station, n]) => ({
  worker: Object.keys(capture.input).indexOf(partition as string),
  station: station as (typeof STATIONS)[number],
  n: n as number,
}));
export const total = (station: (typeof STATIONS)[number]) => capture.local.counts[station];

export type Moment = { title: string; text: string };

export const MOMENTS: Moment[] = [
  { title: "Each worker counts its own rides", text: "Worker 1 turns its five rides into three sub-totals: A 3, B 1 and C 1. Nothing has moved yet." },
  {
    title: "Only the sub-totals travel",
    text: `${capture.local.rows_crossing} sub-totals cross to the station tasks, not ${capture.raw.rows_crossing} rides. This move is the shuffle.`,
  },
  { title: "Each task adds what arrived", text: `A is 3 + 2 + 4 = ${total("A")}, B is ${total("B")} and C is ${total("C")}, the same counts as sending every ride.` },
];

export const scene: Scene = {
  id: "local-and-distributed-aggregation",
  name: "Counting on three workers",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Three workers, three station tasks" }] };
