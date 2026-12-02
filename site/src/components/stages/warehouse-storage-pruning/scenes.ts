// 6 drawn micro-partitions, 3 days of 2 each, in two layouts (content/claims/e4.md, page plan 2). An illustration:
// nothing is run. A day has to fill more than one box, or keeping rider ids together inside a day would change nothing.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export type Layout = "day" | "day-rider";
export type Filter = "none" | "day" | "rider";
export type Block = { day: number; from: number; to: number };

export const DAY = 2;
export const RIDER = 120_000;
const RIDERS = 500_000;

export const blocksOf = (layout: Layout): Block[] =>
  [1, 2, 3].flatMap((day) =>
    // Loaded by day, each box can hold riders from the whole list; by rider inside a day, each holds half of it.
    [0, 1].map((half) => (layout === "day" ? { day, from: 1, to: RIDERS } : { day, from: (half * RIDERS) / 2 + 1, to: ((half + 1) * RIDERS) / 2 })),
  );

/** A box is read unless its range rules the filter out. */
export const readFor = (block: Block, filter: Filter) =>
  filter === "day" ? block.day === DAY : filter === "rider" ? block.from <= RIDER && RIDER <= block.to : true;

export const said = (layout: Layout, filter: Filter) =>
  filter === "none" ? "6 micro-partitions" : `${blocksOf(layout).filter((b) => readFor(b, filter)).length} of 6 scanned`;

type Moment = { layout: Layout; filter: Filter; title: string; caption: string };

export const MOMENTS: readonly Moment[] = [
  { layout: "day", filter: "none", title: "Loaded one day at a time", caption: "Each box is a micro-partition, with the dates and riders it holds. Each day fills two." },
  // The reader may pick another filter on a step, so each filtered step says which example its words describe.
  { layout: "day", filter: "day", title: "Example, one day: 2 of 6 scanned", caption: "For the day filter, four date ranges rule the day out, so those four are pruned: not read." },
  { layout: "day", filter: "rider", title: "Example, one rider: 6 of 6 scanned", caption: "For rider 120,000, every rider range covers it, so none can be ruled out. Same rows and table." },
  { layout: "day-rider", filter: "none", title: "Kept by date, then rider", caption: "Same rows. Inside each day, nearby rider ids now sit together, so rider ranges narrow." },
  { layout: "day-rider", filter: "day", title: "Example, one day: still 2 of 6", caption: "For the day filter, the date still comes first, so it reads no more than before." },
  { layout: "day-rider", filter: "rider", title: "Example, one rider: 3 of 6 scanned", caption: "For rider 120,000, one micro-partition a day can still hold it: fewer than 6, more than one day's 2." },
];

const scene: Scene = {
  id: "warehouse-storage-pruning",
  name: "Which micro-partitions a filter reads",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...MOMENTS.map((m, i) => ({ id: `m${i}`, title: m.title, text: m.caption, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
export const trace: Trace = {
  ...base,
  phases: [{ id: "day", label: "Loaded by day" }, { id: "day-rider", label: "Date, then rider" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: MOMENTS[i].layout })) as Trace["steps"],
};
