// Three made-up rides asked two questions (content/claims/a0.md, PQ-10). A picture of the idea, not a byte layout.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export const COLUMNS = ["ride_id", "rider_id", "started", "zone", "fare"] as const;

export const RIDES = [
  ["r1", "u7", "08:05", "north", "4.50"],
  ["r2", "u2", "08:11", "center", "12.00"],
  ["r3", "u9", "08:20", "south", "7.25"],
] as const;

export const FARES = RIDES.reduce((sum, ride) => sum + Number(ride[4]), 0).toFixed(2);

export type Layout = "row" | "column";
export type Question = "none" | "ride" | "sum";

/** The values as they are kept: each line is a run of values stored together. */
export function lines(layout: Layout) {
  const cell = (ride: number, column: number) => ({ value: RIDES[ride][column], ride, column });
  return layout === "row"
    ? RIDES.map((ride, r) => ({ name: `ride ${ride[0]}`, cells: COLUMNS.map((_, c) => cell(r, c)) }))
    : COLUMNS.map((name, c) => ({ name, cells: RIDES.map((_, r) => cell(r, c)) }));
}

/** "Show ride r2" wants every column of one ride; "sum the fare" wants one column of every ride. */
export const wanted = (question: Question, { ride, column }: { ride: number; column: number }) =>
  (question === "ride" && ride === 1) || (question === "sum" && column === 4);

export const STEPS = [
  {
    question: "ride",
    title: "Show ride r2",
    text: "The app wants all of one ride. Switch the layout: do those five values sit together?",
  },
  {
    question: "sum",
    title: "Add up the fares",
    text: "Finance wants one value from every ride. By column they sit together; by row they are scattered.",
  },
] as const;

const scene: Scene = {
  id: "row-vs-columnar-formats",
  name: "Two questions, two layouts",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s) => ({ id: s.question, title: s.title, text: s.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "ride", label: "One ride" },
    { id: "sum", label: "All fares" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: STEPS[i].question })) as typeof base.steps,
};
