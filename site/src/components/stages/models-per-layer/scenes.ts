// M6's worked example, computed by src/sdde/layers.py (scripts/capture_m6.py), one walkthrough step per message.
// Not a run on any engine.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import computed from "@/generated/modeling/layers.json";

export { computed };
export const six = computed.runs.six;
export const bronze = computed.bronze.six;

export type Run = (typeof computed.steps)[number];

/** The five places a bronze message can end in, in the order the page lists them. */
export const PLACES = [
  { id: "silver", label: "silver", ids: (run: Run) => run.silver.map((r) => r.message) },
  { id: "quarantine", label: "quarantine", ids: (run: Run) => run.quarantine.map((r) => r.message) },
  { id: "repeats", label: "exact repeat", ids: (run: Run) => run.repeats as string[] },
  { id: "replaced", label: "replaced", ids: (run: Run) => run.replaced as string[] },
  { id: "held", label: "held", ids: (run: Run) => run.held as string[] },
] as const;

export const sum = (run: Run) => `${PLACES.map((p) => `${p.ids(run).length} ${p.label}`).join(" + ")} = ${PLACES.reduce((n, p) => n + p.ids(run).length, 0)}`;

// What each arrival does under the page's rules, in arrival order.
const SAID = [
  "A first copy that reads cleanly: silver.",
  "The same ride, version and content as m1: an exact repeat.",
  "The fare 3,00 does not read as a number: quarantine.",
  "Station ST-99 is unknown: silver, on the unknown station row.",
  "A first copy that reads cleanly: silver.",
  "Version 2 of r1 takes the silver row, and m1 is now replaced.",
];

export const scene: Scene = {
  id: "models-per-layer",
  name: "Six messages",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...bronze.map((m, i) => ({ id: m.message, title: `${m.message}: ride ${m.ride}, version ${m.version}`, text: SAID[i], zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Arrivals" }] };
