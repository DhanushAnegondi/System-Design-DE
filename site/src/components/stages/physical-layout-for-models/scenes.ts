// M7's captured PostgreSQL plans (scripts/capture_m7.py), one walkthrough step per query. The indexed layout's plans
// were the same as the monthly ones for every query, so it is not offered as a choice.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/modeling/layout.json";

export { capture };

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export type Query = keyof typeof capture.queries;
export type Layout = "monthly" | "plain";

export const QUERIES: { id: Query; title: string; filter: string }[] = [
  { id: "W1", title: "Rides per station, 15 June", filter: "A one-day range on started_at." },
  { id: "W2", title: "June revenue by plan", filter: "June written as a range on started_at." },
  { id: "W2f", title: "June again, with to_char", filter: "The same month, with a function around started_at." },
  { id: "W2d", title: "June again, through dim_date", filter: "The same month, filtered on the date table." },
  { id: "W3", title: "One rider's five newest rides", filter: "Filters member_key, with no date." },
  { id: "W4", title: "All-time rides per station", filter: "No filter at all." },
];

export const plan = (query: Query, layout: Layout) => capture.queries[query].layouts[layout];
export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const scene: Scene = {
  id: "physical-layout-for-models",
  name: "Six queries",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...QUERIES.map((q) => ({ id: q.id, title: q.title, text: q.filter, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "The queries" }] };
