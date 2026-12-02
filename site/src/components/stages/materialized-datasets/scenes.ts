// One day, two new rides of 10, and two ways of keeping change marks. Every total comes from the PostgreSQL
// capture; the moments between them are ours, in the order the run interleaved them (content/claims/p27.md).
import capture from "@/generated/patterns/p27.json";
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

type Day = (string | number)[];
const total = ([rides, revenue]: Day) => `${rides} rides, ${Number(revenue)}`;

const seed = total(capture.seed.summary[2].slice(1));
const one = total(capture.stale.view);
const two = total(capture.shortcut_unique_marks.base);
const caughtUp = total(capture.one_mark_per_change.next);

export type Verdict = "matches" | "behind, and marked" | "wrong, and no mark left";
export type Lit = "base" | "open" | "marks" | "summary";
export type Moment = {
  rule: "day" | "change";
  title: string;
  text: string;
  base: string;
  /** Ride B's transaction, while it is open. */
  open?: string;
  marks: number;
  summary: string;
  asOf: string;
  verdict: Verdict;
  lit: Lit;
};

const NOT_YET = "the first build";
const RUN = ["the start of run 1", "the start of run 2"];

export const START: Omit<Moment, "title" | "text" | "lit"> = { rule: "day", base: seed, marks: 0, summary: seed, asOf: NOT_YET, verdict: "matches" };

export const MOMENTS: readonly Moment[] = [
  { rule: "day", title: "Ride A is saved", text: "The ride and a mark saying 03-03 changed commit together. The summary is now behind, and it knows it.", base: one, marks: 1, summary: seed, asOf: NOT_YET, verdict: "behind, and marked", lit: "marks" },
  { rule: "day", title: "Ride B starts, not committed yet", text: "B sees that 03-03 already has its one mark, so B adds none. This is the trap.", base: one, open: "ride B, no mark of its own", marks: 1, summary: seed, asOf: NOT_YET, verdict: "behind, and marked", lit: "open" },
  { rule: "day", title: "The job takes the mark and adds up the day", text: "It removes the mark and recomputes 03-03. Ride B is not committed, so it cannot be counted.", base: one, open: "ride B, no mark of its own", marks: 0, summary: one, asOf: RUN[0], verdict: "matches", lit: "summary" },
  { rule: "day", title: "Ride B commits, and the change is lost", text: "The day holds one ride more than the summary, and no mark asks anyone to look again. It stays wrong until something else touches that day.", base: two, marks: 0, summary: one, asOf: RUN[0], verdict: "wrong, and no mark left", lit: "base" },
  { rule: "change", title: "Start again, with one mark for every change", text: "Same moment as before: A is saved, B is still open. This time B writes a mark of its own, inside its own transaction.", base: one, open: "ride B and its mark", marks: 1, summary: seed, asOf: NOT_YET, verdict: "behind, and marked", lit: "open" },
  { rule: "change", title: "The job takes only the mark it can see", text: "It claims A's mark and recomputes the day. B's mark is not committed, so it is left alone.", base: one, open: "ride B and its mark", marks: 0, summary: one, asOf: RUN[0], verdict: "matches", lit: "summary" },
  { rule: "change", title: "Ride B commits, and its mark arrives with it", text: "The summary is behind again, but the waiting mark says which day to redo.", base: two, marks: 1, summary: one, asOf: RUN[0], verdict: "behind, and marked", lit: "marks" },
  { rule: "change", title: "The next run catches up", text: "Summary and rides agree, no mark is waiting, and the time shown has moved forward. Nothing was lost.", base: two, marks: 0, summary: caughtUp, asOf: RUN[1], verdict: "matches", lit: "summary" },
];

export const scene: Scene = {
  id: "materialized-datasets",
  name: "Where does a new ride go?",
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
    { id: "day", label: "One mark a day" },
    { id: "change", label: "One mark a change" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: MOMENTS[i].rule })) as typeof base.steps,
};
