// The captured PyIceberg run (scripts/capture_patterns.py p07): day summaries, and five walkthrough steps on
// the one filtered overwrite and two repeats of it. The order of the steps is ours.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p07.json";

export { capture };

/** [day, sensor, readings, input revision], as the capture lists a row. */
export type Row = (string | number)[];

export const rowsOf = (rows: unknown) => rows as Row[];
export const short = (day: string | number) => String(day).slice(5);
export const total = (rows: Row[]) => rows.reduce((sum, r) => sum + (r[2] as number), 0);
export const counted = (rows: Row[]) => `${rows.length} rows, ${total(rows)} readings`;

/** One line a day: the day, its "sensor readings" pairs and its row count. */
export function days(rows: Row[]) {
  const by = new Map<string, Row[]>();
  for (const r of rows) by.set(short(r[0]), [...(by.get(short(r[0])) ?? []), r]);
  return [...by].map(([day, mine]) => ({ day, "sensor and readings": mine.map((r) => `${r[1]}:${r[2]}`).join(", "), rows: mine.length }));
}

const swap = capture.pointer_swap;
export const before = rowsOf(swap.rows_just_before_commit);
export const after = rowsOf(swap.rows_after_commit);
export const prefix = (name: string) => name.slice(0, 14);

export type SwapFrame = Frame & { pointer: "old" | "new"; added: boolean; said?: string };

const frame = (id: string, title: string, text: string, rest: Pick<SwapFrame, "pointer" | "added" | "said">): SwapFrame => ({ id, title, text, zones: [], at: {}, ...rest });

const frames: SwapFrame[] = [
  frame("ready", "", "", { pointer: "old", added: false }),
  frame("write", "New files are written", "The job writes new data files for 07-02. The catalog still points at the old table version, so a reader still gets the old rows.", { pointer: "old", added: true, said: "new files written, not committed" }),
  frame("swap", "The pointer moves once", "The commit swaps the catalog's pointer. The same second reader now gets the corrected day, with sensor C gone.", {
    pointer: "new", added: true, said: `${swap.pointer_updates} pointer update: ${swap.snapshot_ops.join(", ")}`,
  }),
  frame("again", "The same input runs again", "Our loader reads the day first, finds the same revision with the same rows, and writes nothing.", { pointer: "new", added: true, said: "same input: unchanged, nothing added" }),
  frame("older", "Yesterday's input comes back", "It carries a lower input revision than the stored day, so the loader refuses it.", { pointer: "new", added: true, said: "older input: refused, nothing added" }),
];

export const scene: Scene & { frames: SwapFrame[] } = {
  id: "overwrite-partition-or-table",
  name: "Overwrite one day",
  note: "",
  items: [],
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One corrected day" }] };
