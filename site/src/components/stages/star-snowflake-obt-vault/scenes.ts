// M5's captured PostgreSQL results (scripts/capture_shapes.py), and four walkthrough steps on one region correction.
// The order of the steps is ours.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/modeling/shapes.json";

export { capture };

export const LAYOUTS = [
  { id: "star", label: "Star", table: "dim_account" },
  { id: "snowflake", label: "Snowflake shape", table: "dim_country" },
  { id: "obt", label: "One big table", table: "obt_invoice" },
] as const;
export type Layout = (typeof LAYOUTS)[number]["id"];

export const joinsOf = (id: Layout) => capture.practice.queries[id].joins || "no";
export const changed = (id: Layout) => capture.practice.correction[id].rows_changed;
export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** Result rows of a query as table cells. */
export const cells = (rows: (string | number)[][], columns: string[]) => rows.map((row) => Object.fromEntries(columns.map((c, i) => [c, String(row[i])])));

const frame = (id: string, title: string, text: string): Frame => ({ id, title, text, zones: [], at: {} });

const frames: Frame[] = [
  frame("start", "Three layouts, one fix to make", "Germany was filed under the wrong region. All history should show the new one."),
  frame("snowflake", "Snowflake shape: one place", `The region is written once, in dim_country: ${count(changed("snowflake"), "row")} changes.`),
  frame("star", "Star: once per German account", `Each German account row carries the region: ${count(changed("star"), "row")} change in dim_account.`),
  frame("obt", "One big table: once per German invoice", `Each German invoice row carries the region: ${count(changed("obt"), "row")} change.`),
];

export const scene: Scene = {
  id: "star-snowflake-obt-vault",
  name: "Correcting one region",
  note: "",
  items: [],
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One correction" }] };
