// A 90-day backfill against one database. From the simulation (scripts/capture_patterns.py p20).
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p20.json";

export { capture };

export const RUNNERS = ["1", "4", "16"] as const;
export type Runners = (typeof RUNNERS)[number];

export const MOMENTS = [
  { title: "Runners start", text: "Each runner takes one ride day to reload." },
  { title: "Connections add up", text: "Each runner opens 8 database connections. Our jobs may use 40 of the server's 100." },
  { title: "Pick the number", text: "Day loads share only the database, so 4 run at once. The balance job needs yesterday, so 1." },
];

export const scene: Scene = {
  id: "concurrency-limits",
  name: "A 90-day backfill",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "90 ride days, one database" }] };
