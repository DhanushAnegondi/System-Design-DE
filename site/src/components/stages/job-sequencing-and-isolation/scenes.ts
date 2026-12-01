// One nightly run of five steps with one failure. From the simulation (scripts/capture_patterns.py p17).
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p17.json";

export { capture };

export const STEPS = [
  { id: "pull", reads: "the app database", stores: "raw file" },
  { id: "load", reads: "raw file", stores: "staging rows" },
  { id: "facts", reads: "staging rows", stores: "ride facts" },
  { id: "totals", reads: "ride facts", stores: "station totals" },
  { id: "report", reads: "station totals", stores: "sent log line" },
] as const;
export type StepId = (typeof STEPS)[number]["id"];
export const minutes = (id: StepId) => capture.minutes[id];
export const failure = (id: string) => capture.failures.find((f) => f.fail_at === id)!;

export type Moment = { title: string; text: string };

export const MOMENTS: Moment[] = [
  { title: "One step fails", text: "A step fails at the end of its work, so that work has to happen again." },
  { title: "Run it again", text: "One task starts from the top. Five tasks start at the step that failed." },
  { title: "What it cost", text: "Compare the minutes repeated and the emails the finance team received." },
];

export const scene: Scene = {
  id: "job-sequencing-and-isolation",
  name: "One failure in a nightly run",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Five steps, one ride day" }] };
