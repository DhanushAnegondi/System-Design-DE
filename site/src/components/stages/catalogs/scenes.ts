// Two writers race on one version of `rides` (content/claims/e2.md, claims 9, 11, 12 and the practice set). Nothing
// here is a run: the versions come from the swap rule in rules.ts, and the other readings are the example we state.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { swap } from "./rules";

export type Frame = { pointer: string; load: string; delete: string; request: string };

const first = swap(7, 7);
const refused = swap(first.version, 7);
const second = swap(refused.version, first.version);
const third = swap(second.version, second.version);
const at = (version: number) => `version ${version}`;

/** What is on screen at each step; frame 0 is the ready state. */
export const FRAMES: readonly Frame[] = (() => {
  const ready: Frame = { pointer: at(7), load: "batch started before the request", delete: "not started", request: "open" };
  const read: Frame = { ...ready, load: "read version 7", delete: "read version 7" };
  const wrote: Frame = { ...read, load: "files written, not visible", delete: "files written, not visible" };
  const loaded: Frame = { ...wrote, pointer: at(first.version), load: `committed 7 to ${first.version}` };
  const lost: Frame = { ...loaded, delete: "swap from 7 refused" };
  const checked: Frame = { ...lost, delete: `checked against ${first.version}` };
  const won: Frame = { ...checked, pointer: at(second.version), delete: `committed ${first.version} to ${second.version}` };
  const looked: Frame = { ...won, load: "older backfill still running", delete: `no rider rows in ${second.version}` };
  const closed: Frame = { pointer: at(third.version), load: `older backfill committed ${second.version} to ${third.version}`, delete: `no rider rows in ${third.version}`, request: "closed" };
  return [ready, read, wrote, loaded, lost, checked, won, looked, closed];
})();

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Both read 7", "The load job, started before the request, and the delete job each read rides at version 7."],
  ["Both write files", "Each writes its own data and metadata files. Readers still see version 7."],
  ["The load commits first", "The load swaps the pointer from 7 to 8, because 7 is still the current one."],
  ["The delete is refused", "The delete tries to swap from 7, but the version ID has changed, so it is refused."],
  ["Check, then retry", "It reloads 8 and checks its assumptions. In this example they still hold."],
  ["The delete commits 9", "It applies the delete again on 8 and swaps to 9, so both changes are in."],
  ["Look for the rider", "No rider rows in 9. It stays open: a backfill started before the request still runs."],
  ["Close the request", "The backfill commits 10. The job looks again, finds no rows, and the request is closed."],
] as const;

const scene: Scene = {
  id: "catalogs",
  name: "Two writers on one version",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => ["read", "race", "retry", "close"][Math.floor(i / 2)];
export const trace: Trace = {
  ...base,
  phases: [{ id: "read", label: "Read" }, { id: "race", label: "Race" }, { id: "retry", label: "Retry" }, { id: "close", label: "Close" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
