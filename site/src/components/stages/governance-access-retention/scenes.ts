// The u42 delete through the clocks (content/claims/e5.md, claim 20). Every time is our example, not a run: the
// dates come from the arithmetic in rules.ts.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { cutoff, day, deadline, eligibleAt, firstExpiryRun, show, utc } from "./rules";

export type Frame = { when: string; request: string; tables: string; snapshot: string; versions: string; raw: string };

const ASKED = utc(3, 1, 10);
const COMMITTED = utc(3, 1, 10, 5);
const SNAPSHOT = utc(3, 1, 8);
// The nightly sync, the only writer of riders, runs at 03:00. The request closed at 10:05 (no load was running), so the
// sync of 2 March drops u42; the riders snapshot that still holds u42 is the one of 1 March 03:00.
const SYNC = utc(3, 2, 3);
const RIDERS_SNAPSHOT = utc(3, 1, 3);
const AGE = 5;
const RUN_HOUR = 2;
const first = firstExpiryRun(SNAPSHOT, AGE, RUN_HOUR);
if (firstExpiryRun(RIDERS_SNAPSHOT, AGE, RUN_HOUR) !== first) throw new Error("both old snapshots must expire in the same run");
const early = first - 86_400_000;
const hhmm = (at: number) => show(at).slice(-5);

/** What is on screen at each step; frame 0 is the ready state. */
export const FRAMES: readonly Frame[] = (() => {
  const ready: Frame = {
    when: show(utc(3, 1, 9)),
    request: "none yet",
    tables: "u42 rows in rides and riders",
    snapshot: `${day(SNAPSHOT)} ${hhmm(SNAPSHOT)} snapshot, current`,
    versions: "files have current versions",
    raw: "hold u42's lines",
  };
  const asked: Frame = { ...ready, when: show(ASKED), request: `open, deadline ${show(deadline(ASKED, 30))}` };
  const hidden: Frame = {
    ...asked,
    when: show(COMMITTED),
    request: "hidden, not removed",
    tables: "no u42 row in rides: hidden",
    snapshot: `${day(SNAPSHOT)} ${hhmm(SNAPSHOT)} snapshot holds u42 rows, kept`,
  };
  const young: Frame = {
    ...hidden,
    when: show(early),
    tables: "no u42 row in rides or riders: hidden",
    snapshot: `cutoff ${show(cutoff(early, AGE))}: ${hhmm(SNAPSHOT)} and riders' ${hhmm(RIDERS_SNAPSHOT)} are younger, kept`,
  };
  const expired: Frame = {
    ...young,
    when: show(first),
    snapshot: `cutoff ${show(cutoff(first, AGE))}: both expired, files deleted`,
    versions: "delete markers, old versions kept as noncurrent",
  };
  const rule: Frame = { ...expired, when: `${show(first)} to ${show(eligibleAt(first, 7))}`, versions: `7-day rule frees them ${show(eligibleAt(first, 7))}, no completion time` };
  const byId: Frame = { ...rule, when: `${show(first)}, after the expiry`, versions: "deleted by version id, none left" };
  const raw: Frame = { ...byId, when: `${day(first)}, same run`, raw: "rewritten without u42, old version deleted by id" };
  const closed: Frame = { ...raw, when: `${day(first)}, after the check`, request: "removed: the check found no u42", tables: "no u42 rows" };
  return [ready, asked, hidden, young, expired, rule, byId, raw, closed];
})();

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["The request", `${show(ASKED)}: u42 joins the deletion list. The request is open, deadline ${show(deadline(ASKED, 30))}.`],
  ["Hidden at once", `The delete commits at ${hhmm(COMMITTED)}: no u42 row in rides, yet the ${hhmm(SNAPSHOT)} snapshot still holds it.`],
  ["Riders, then too young", `${show(SYNC)}: the sync drops u42 from riders. ${day(early)}: cutoff ${show(cutoff(early, AGE))} keeps both.`],
  ["Expired", `${day(first)}: the cutoff is ${show(cutoff(first, AGE))}. Both snapshots expire; their files get delete markers.`],
  ["A marker is not removal", `The old versions stay. A 7-day lifecycle rule frees them ${show(eligibleAt(first, 7))}, no completion time.`],
  ["Delete by version id", "Our job lists the old versions of the removed files and deletes each by version id."],
  ["Raw files", "Raw files have their own clock: the job rewrites the u42 file and deletes its old version."],
  ["Check, then removed", "The check finds no u42 in tables, snapshots, old versions or raw files. Request removed."],
] as const;

const scene: Scene = {
  id: "governance-access-retention",
  name: "The u42 delete through the clocks",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const phaseOf = (i: number) => (i < 2 ? "request" : i < 5 ? "clocks" : "removal");
export const trace: Trace = {
  ...base,
  phases: [{ id: "request", label: "Request" }, { id: "clocks", label: "Clocks" }, { id: "removal", label: "Removal" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: phaseOf(i) })) as Trace["steps"],
};
