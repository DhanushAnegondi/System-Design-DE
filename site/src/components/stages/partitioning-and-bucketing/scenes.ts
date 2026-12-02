// One set of 300 rides, three layouts, and which parts each read opens. Part names and row counts come from the
// PostgreSQL capture (the plans' relation names); the moments are ours (content/claims/p25.md, page plan).
import capture from "@/generated/patterns/p25.json";
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export const DAYS = ["03-01", "03-02", "03-03"];
export const BUCKETS = ["b0", "b1", "b2", "b3"];

export type Layout = "day" | "rider" | "both";
export const SPLIT: Record<Layout, string> = { day: "by ride_day", rider: "by hash of rider_id", both: "by day, then rider hash" };

/** ride_r_20260301 -> "03-01", ride_h_3 -> "b3", ride_rh_20260301_3 -> "03-01 b3". */
const part = (leaf: string) => {
  const [, day, bucket] = leaf.match(/^ride_r?h?(?:_2026(\d{4}))?(?:_(\d))?$/)!;
  return [day && `${day.slice(0, 2)}-${day.slice(2)}`, bucket && `b${bucket}`].filter(Boolean).join(" ");
};

const { range, hash, both } = capture.layouts;
const reading = (layout: Layout, query: string, got: { leaves: string[]; rows: number }) => ({ layout, query, open: got.leaves.map(part), rows: got.rows });
const DAY = "ride_day = 03-01";
const RIDER = "rider_id = r007";

export const MOMENTS = [
  { title: "One day, split by day", text: "The filter names the split column, so the other two days are not read.", ...reading("day", DAY, range.day) },
  { title: "One rider, split by day", text: "The filter names no day, so every partition is opened to find a handful of rides.", ...reading("day", RIDER, range.rider) },
  { title: "One rider, split by rider", text: "A hash of r007 picks one of four buckets, here the last one.", ...reading("rider", RIDER, hash.rider) },
  { title: "One day, split by rider", text: "A day says nothing about a rider's bucket, so the daily total now pays.", ...reading("rider", DAY, hash.day) },
  { title: "One day, split by both", text: "Each day holds four buckets, and all four of the asked day are opened.", ...reading("both", DAY, both.day) },
  { title: "One rider, split by both", text: "The rider's bucket is opened once on each day.", ...reading("both", RIDER, both.rider) },
  { title: "A rider on one day", text: "Both split columns are in the filter, so a single part is left.", ...reading("both", `${DAY} and ${RIDER}`, both.day_and_rider) },
] as const;

export const scene: Scene = {
  id: "partitioning-and-bucketing",
  name: "Which parts a read opens",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "day", label: "Split by day" },
    { id: "rider", label: "Split by rider" },
    { id: "both", label: "Split by both" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: MOMENTS[i].layout })) as typeof base.steps,
};
