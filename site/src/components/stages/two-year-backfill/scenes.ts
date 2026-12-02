// Order ord_1 across the bulk copy and the replay. An illustration of the rules in content/claims/g4.md; nothing is run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { merge, type Row } from "./rules";

const paid: Row = { status: "paid", version: 2 };
const shipped: Row = { status: "shipped", version: 3 };
const placed: Row = { status: "placed", version: 1 };

const say = (r: Row) => `${r.status}, version ${r.version}`;

const older = merge(paid, placed);
const newer = merge(older[0], shipped);
const again = merge(newer[0], shipped);

/** What is on screen after each step; the first is the start. */
export const STATES = [
  { source: say(paid), brings: "nothing yet", table: "no row yet", did: "waiting" },
  { source: say(paid), brings: `the day: ${say(paid)}`, table: `${say(paid)}, counted`, did: "day copied" },
  { source: say(shipped), brings: "nothing", table: `${say(paid)}, counted`, did: "not copied yet" },
  { source: say(shipped), brings: `older batch: ${say(placed)}`, table: `${say(older[0])}, counted`, did: older[1] },
  { source: say(shipped), brings: `batch: ${say(shipped)}`, table: `${say(newer[0])}, counted`, did: newer[1] },
  { source: say(shipped), brings: `same batch again: ${say(shipped)}`, table: `${say(again[0])}, counted`, did: again[1] },
];

const MOMENTS = [
  { phase: "copy", label: "Bulk copy", title: "The day is copied", text: "The bulk copy reads the day and writes ord_1." },
  { phase: "ship", label: "Shipped", title: "The shop ships it", text: "The source moves on. The new table does not know yet." },
  { phase: "older", label: "Older batch", title: "An older batch is ignored", text: "Version 1 is older than 2, so a replay cannot go back." },
  { phase: "newer", label: "Newer batch", title: "The newer batch applies", text: "Version 3 is higher, so it replaces the row." },
  { phase: "again", label: "Again", title: "A crash, then the same batch", text: "Same version, same data: nothing changes." },
];

const scene: Scene = {
  id: "two-year-backfill",
  name: "Order ord_1",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...MOMENTS.map((m) => ({ id: m.phase, title: m.title, text: m.text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// One phase for each step. The cast is safe: there are always five.
export const trace: Trace = {
  ...base,
  phases: MOMENTS.map((m) => ({ id: m.phase, label: m.label })) as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: MOMENTS[i].phase })) as Trace["steps"],
};
