// One billing job against a count-based cleaner (content/claims/a5.md, worked case). The numbers are assumed, not
// from a run: a commit every 5 minutes, a reader every hour.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export const COMMIT_MINUTES = 5;
/** The longest absence drawn, which sets the width of the bars. */
export const LONGEST = 240;
/** Minutes since billing last read. State 0 is before its first read; state n is after step n. */
export const AWAY = [0, 0, 60, 120, 240];

export const STEPS = [
  { title: "Billing reads", text: "Billing reads the latest value of each changed ride, not every change, and remembers where it stopped." },
  { title: "The next hourly run", text: "It asks for the latest value of each ride changed since that place, 12 commits back: past the 10-commit estimate, inside the 36-commit one." },
  { title: "One run missed", text: "A run failed, so the place billing remembers is now two hours old." },
  { title: "Four hours down", text: "Longer than either estimated window. Check the place: if it is gone, reload from the source and compare ride by ride." },
];

export const scene: Scene = {
  id: "table-formats-compared",
  name: "One hourly reader and the cleaner",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s, i) => ({ id: `step-${i + 1}`, ...s, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One hourly reader" }] };
