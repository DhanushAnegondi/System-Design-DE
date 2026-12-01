// The local-disk run (scripts/capture_patterns.py p03): the writer's seven states, and what each start reads.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p03.json";

export { capture };
export const total = capture.marker.files.reduce((sum, f) => sum + f.rows, 0);
export const short = (hash: string) => `${hash.slice(0, 8)}…`;

const FRAMES: [title: string, text: string][] = [
  ["part-1 lands", "The first file of 100 rides is in the folder."],
  ["part-2 is half written", "The second file holds half of its rides so far."],
  ["part-2 is complete", "The second file now holds all of its rides."],
  ["part-3 lands", "All three data files are there, with no marker yet."],
  ["The marker, temporary name", "The writer writes the marker under a temporary name."],
  ["The marker gets its name", "A rename gives the marker its real name."],
];

export const scene: Scene = {
  id: "readiness-markers-and-triggers",
  name: "The writer, step by step",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...FRAMES.map(([title, text], i) => ({ id: capture.steps[i + 1].step, title, text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Writer" }] };
