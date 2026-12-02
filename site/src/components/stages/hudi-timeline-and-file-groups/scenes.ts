// One file group over four steps, under both table types (content/claims/a4.md, illustrated example). The rows are
// made up for the drawing, not from a run. Compaction in step 4 is asked for; no count triggers it.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export type TableType = "cow" | "mor";
export type File = { name: string; r2: number };
export type State = {
  /** File slices, oldest first; each starts with its base file. The last one is current. */
  slices: File[][];
  timeline: string[];
};

const base = (n: number, r2: number): File => ({ name: `base v${n}`, r2 });
const log = (n: number, r2: number): File => ({ name: `log ${n}`, r2 });

const V1 = base(1, 600);
const COW: State[] = [
  { slices: [], timeline: [] },
  { slices: [[V1]], timeline: ["commit"] },
  { slices: [[V1], [base(2, 300)]], timeline: ["commit", "commit"] },
  { slices: [[V1], [base(2, 300)], [base(3, 0)]], timeline: ["commit", "commit", "commit"] },
];
// Copy-on-write has no logs to merge, so step 4 changes nothing.
COW.push(COW[3]);

const LOGGED = [V1, log(1, 300), log(2, 0)];
const MOR: State[] = [
  { slices: [], timeline: [] },
  { slices: [[V1]], timeline: ["delta commit"] },
  { slices: [LOGGED.slice(0, 2)], timeline: ["delta commit", "delta commit"] },
  { slices: [LOGGED], timeline: ["delta commit", "delta commit", "delta commit"] },
  { slices: [LOGGED, [base(2, 0)]], timeline: ["delta commit", "delta commit", "delta commit", "commit (compaction)"] },
];

/** State 0 is before the first write; state n is after step n. */
export const STATES: Record<TableType, State[]> = { cow: COW, mor: MOR };

/** r2's fare as each query type returns it: a snapshot reads the whole current slice, read-optimized its base file only. */
export function answers({ slices }: State) {
  const current = slices.at(-1);
  return current && { snapshot: current.at(-1)!.r2, optimized: current[0].r2 };
}

export const STEPS = [
  { title: "First write", text: "Three rides land in one base file, and so far both table types look the same." },
  { title: "First refund", text: "r2 drops to 300: copy-on-write makes a new base file, merge-on-read adds a log." },
  { title: "Second refund", text: "r2 drops to 0, yet merge-on-read's base file, read on its own, still says 600." },
  { title: "Compaction", text: "On request, merge-on-read merges its logs into a new base file; copy-on-write has none." },
];

export const scene: Scene = {
  id: "hudi-timeline-and-file-groups",
  name: "One file group, two table types",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s, i) => ({ id: `step-${i + 1}`, ...s, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One file group" }] };
