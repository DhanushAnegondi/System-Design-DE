// Rider r7's row, step by step (content/claims/b1.md, "The stage"). An illustration: nothing is run, and the
// transaction numbers are made up. The two report values are what a read made at that moment would return.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export type Version = { credit: number; xmin: number; xmax: number };

const OLD: Version = { credit: 100, xmin: 90, xmax: 0 };
const REPLACED: Version = { ...OLD, xmax: 105 };
const NEW: Version = { credit: 130, xmin: 105, xmax: 0 };

export type Moment = {
  versions: readonly Version[];
  refund: string;
  rc: string;
  rr: string;
  /** What this step just wrote or changed: the one thing in the accent colour. */
  live?: "new" | "rc";
  asks?: readonly [rc: string, rr: string];
  title: string;
  caption: string;
};

const READS = ["Read Committed", "Repeatable Read"] as const;

export const READY: Moment = { versions: [OLD], refund: "not started", rc: "not read yet", rr: "not read yet", title: "", caption: "" };

export const MOMENTS: readonly Moment[] = [
  { versions: [OLD], refund: "not started", rc: "100", rr: "100", title: "The report reads r7", caption: "There is one version of the row, so a read at either level would return 100." },
  { versions: [REPLACED, NEW], refund: "not committed", rc: "100", rr: "100", live: "new", title: "The refund adds a new version", caption: "The old row stays, and until the refund commits a read still returns 100." },
  { versions: [REPLACED, NEW], refund: "committed", rc: "130", rr: "100", live: "rc", title: "The refund commits", caption: "A new Read Committed read would see 130, while the report's snapshot still gives 100." },
  { versions: [REPLACED, NEW], refund: "committed", rc: "130", rr: "100", live: "rc", title: "Same report, same row: 130 or 100", caption: "The report reads again without waiting, and its isolation level picks the version." },
  {
    versions: [NEW], refund: "committed", rc: "130", rr: "130", asks: ["new query", "new transaction"], title: "The old version is cleaned up",
    caption: "Once no snapshot needed the old version it could go, and a later vacuum removed it.",
  },
];

export const readsOf = (moment: Moment) => moment.asks ?? READS;

const scene: Scene = {
  id: "postgres-mvcc",
  name: "One row, two readers",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...MOMENTS.map((m, i) => ({ id: `m${i}`, title: m.title, text: m.caption, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 2 ? "open" : i < 4 ? "committed" : "cleanup");
export const trace: Trace = {
  ...base,
  phases: [{ id: "open", label: "Refund open" }, { id: "committed", label: "Refund committed" }, { id: "cleanup", label: "Cleanup" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
