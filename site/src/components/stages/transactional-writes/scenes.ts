// The captured night bill as eight steps (scripts/capture_patterns.py p10). Steps 1 to 5 follow the run that was
// refused (s2); steps 6 to 8 the run with the run record (s5), which started from empty tables too.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p10.json";

export { capture };

export const BAD_AMOUNT = -150;
export type RowId = "c1" | "c2" | "c3" | "total" | "run";
export const ORDER: RowId[] = ["c1", "c2", "c3", "total", "run"];
export const LABELS: Record<RowId, string> = {
  c1: "charge c1  200",
  c2: "charge c2  350",
  c3: "charge c3  150",
  total: `total  ${capture.s5.total[0][0]}`,
  run: "run record 2026-11-26",
};

export type Moment = { title: string; text: string; job: RowId[]; reader: RowId[]; note: string; refused?: boolean };

const open = "transaction open";
const all = ORDER;
const early: RowId[] = ["c1", "c2", "total", "run"];

export const MOMENTS: Moment[] = [
  { title: "The job begins", text: "It writes the run record and the total. Nobody else can read them.", job: ["total", "run"], reader: [], note: open },
  { title: "Two charges", text: `Another session still counts ${capture.s2.seen_before_error.charges} charges and ${capture.s2.seen_before_error.night_total} totals.`, job: early, reader: [], note: open },
  { title: "The third is refused", text: "A check refuses a negative amount, so c3 is not written.", job: early, reader: [], note: `c3 ${BAD_AMOUNT} refused: ${capture.s2.sqlstate}`, refused: true },
  { title: "The block is stuck", text: "The next statement is refused until the job rolls back.", job: early, reader: [], note: `next statement refused: ${capture.s2.next_statement}`, refused: true },
  { title: "Rollback", text: "All three tables are empty. No part of this attempt is kept.", job: [], reader: [], note: "rolled back" },
  { title: "Run again", text: "This time c3 is 150. All five rows are written; no other session can read them yet.", job: all, reader: [], note: open },
  { title: "Commit: all at once", text: "The five rows become readable together, in one step.", job: [], reader: all, note: "committed" },
  { title: "The job runs twice", text: "The run record is already there, so the second run writes nothing.", job: [], reader: all, note: `${capture.s5.again}: nothing written` },
];

export const scene: Scene = {
  id: "transactional-writes",
  name: "One night bill",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One night bill" }] };
