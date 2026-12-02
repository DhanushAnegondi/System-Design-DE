// The captured PostgreSQL run (scripts/capture_patterns.py p08): six walkthrough steps on one bad-unit run
// and its repair. The order of the steps is the capture's recovery case.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p08.json";

export { capture };

/** [store, product, quantity, source version, deleted], as the capture lists a row. */
export type Row = (string | number | boolean | null)[];
export const rowsOf = (rows: unknown) => rows as Row[];
export const key = (r: readonly unknown[]) => `${r[0]} ${r[1]}`;
/** A row's quantity, version and delete mark in one phrase. */
export const held = (r: Row) => `${r[2] ?? "empty"}, v${r[3]}${r[4] ? ", deleted" : ""}`;
export const outcomes = (list: unknown) => (list as unknown[][]).map((o) => o[1]).join(", ");

const { recovery, practice } = capture;
export const undone = recovery.undo_order.map((u) => u[0]).join(", ");

/** The two stock rows the bad run hit, in the given table. */
export const hit = (rows: unknown) => ["S1 milk", "S3 milk"].map((k) => rowsOf(rows).find((r) => key(r) === k)!);

export type MergeFrame = Frame & { who: string; rows: Row[]; said?: string };

const frame = (id: string, title: string, text: string, rest: Pick<MergeFrame, "who" | "rows" | "said">): MergeFrame => ({ id, title, text, zones: [], at: {}, ...rest });

const start = hit(practice.before);
const bad = hit(recovery.after_bad_run);

const frames: MergeFrame[] = [
  frame("ready", "", "", { who: "merge job", rows: start }),
  frame("bad", "A run writes cases as bottles", "A unit bug writes the case count as a bottle count, and both changes are accepted.", { who: "merge job, bad code", rows: bad, said: outcomes(recovery.corrected_same_id.outcomes) }),
  frame("same", "Fixed code, same batch ID", "This batch ID was already applied with this input, so the stored outcomes come back.", { who: "merge job, fixed code", rows: bad, said: "stored outcomes, nothing written" }),
  frame("new", "Fixed code, new batch ID", "The version is now equal but the content differs. Fixed code alone cannot repair the rows.", { who: "merge job, fixed code", rows: bad, said: outcomes(recovery.corrected_new_id.outcomes) }),
  frame("undo", "A person undoes, newest first", "With loads paused, newer runs are undone first; undoing the bad run first was refused.", { who: "undo job", rows: start, said: `undone: ${undone}` }),
  frame("again", "The same batches again", "The kept batches run again in order. S3 milk is right, and S1 milk has the later value.", { who: "merge job, fixed code", rows: hit(recovery.final), said: "reapplied in the first order" }),
];

export const scene: Scene & { frames: MergeFrame[] } = {
  id: "merge-and-stateful-merge",
  name: "Merge and undo",
  note: "",
  items: [],
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "A bad run" }] };
