// One bike-share night split over workers. Times and rule answers come from the simulation
// (scripts/capture_patterns.py p19); the inputs below are the page's stated assumptions.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p19.json";

export { capture };

export const ZONES = 200;
export const MINUTES = 3;
export const START = 60; // 01:00, in minutes after midnight
export const DEADLINE = 6 * 60;
export const CONNECTIONS = capture.spare_connections_at_16 + 16;

export type Width = "1" | "16" | "128";
export const WIDTHS: Width[] = ["1", "16", "128"];

export const clock = (t: number) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
export const minutesAt = (width: Width) => capture.minutes_by_concurrency[width];
export const endsAt = (width: Width) => START + minutesAt(width);

export type Moment = { title: string; text: string };

export const MOMENTS: Moment[] = [
  { title: "Split: hand out the files", text: "As many workers start as your limit allows, and each one takes a single zone's file." },
  { title: "Choose: the bad file takes the other path", text: "A file that passes its check is loaded, while the broken one steps aside into quarantine without stopping the rest." },
  { title: "Join: count everyone before publishing", text: "The join publishes only when every expected zone is either loaded or listed as quarantined." },
];

export const scene: Scene = {
  id: "fan-out",
  name: "200 zone files, split and sorted",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One night, 200 files" }] };
