// One file of six row groups, asked three filters, in three versions. Day ranges and selected groups come from the
// capture (data/patterns/a1); the steps and their words are ours (content/claims/a1.md, PQ-10).
import capture from "@/generated/patterns/a1.json";
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export type File = keyof typeof capture.prune;
export const FILES: { value: File; label: string; title: string }[] = [
  { value: "day_order", label: "Day order", title: "Written in day order" },
  { value: "shuffled", label: "Shuffled", title: "Same rides, shuffled" },
  { value: "no_stats", label: "No statistics", title: "Day order, no statistics" },
];

export const STEPS = [
  {
    filter: "day",
    said: "day = 03-04",
    title: "Finance asks for one day",
    text: "Ask for 4 March, then switch files: a group can be left out only when its day range rules that day out.",
  },
  {
    filter: "zone",
    said: "zone = north",
    title: "One zone",
    text: "North rides are in every slice of 100, so no version of the file can leave a group out.",
  },
  {
    filter: "high_fare",
    said: "fare_cents > 99,999",
    title: "A fare nobody paid",
    text: "No fare is that high: with statistics no group is selected, and without them all six are.",
  },
] as const;

export type Filter = (typeof STEPS)[number]["filter"];

// The highest fare in the file: day order keeps one footer range per group.
const topFare = Math.max(...capture.chunks.groups.map((g) => Number(g.columns.find((c) => c.name === "fare_cents")!.max)));

/** Why the same groups are or are not selected, for a filter on a column the cards do not show. */
export function whyOf(file: File, filter?: Filter) {
  if (!filter || filter === "day") return null;
  if (file === "no_stats") return "Without statistics, no group can be ruled out.";
  return filter === "zone"
    ? "The cards show days, not zones. North rides are in every group, so none can be left out."
    : `The cards show days, not fares. The highest fare in the file is ${topFare.toLocaleString("en-US")}, below the filter.`;
}

/** The six blocks: the day range the footer holds, and whether the filter selects the group. */
export function groupsOf(file: File, filter?: Filter) {
  const picked: number[] = filter ? capture.prune[file][filter] : [];
  return capture.day_ranges[file].map((range, i) => {
    const [low, high] = range ? range.map((day) => day.slice(5)) : [];
    return {
      number: i + 1,
      range: !range ? "No statistics" : low === high ? `day ${low}` : `days ${low} to ${high}`,
      selected: picked.includes(i),
    };
  });
}

const scene: Scene = {
  id: "parquet-inside",
  name: "Which row groups a filter selects",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s) => ({ id: s.filter, title: s.title, text: s.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "day", label: "One day" },
    { id: "zone", label: "One zone" },
    { id: "high_fare", label: "High fare" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: STEPS[i].filter })) as typeof base.steps,
};
