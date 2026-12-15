// One ride through the four hops, the first copy, and a six hour capture outage (content/claims/g10.md, claims 3, 8, 10, 17
// and 18). A simulation of the sheet's arithmetic: every time comes from the assumed inputs in rules.ts, nothing is run.
// The ready frame is "nothing yet".
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export const BOXES = [
  { id: "source", title: "Source" },
  { id: "capture", title: "Capture" },
  { id: "warehouse", title: "Warehouse" },
  { id: "reader", title: "Reader" },
  { id: "fresh", title: "Freshness" },
] as const;
export type Box = (typeof BOXES)[number]["id"];
export type Frame = Record<Box, string>;

export const VARIANTS = [
  { value: "task", label: "Stream and task" },
  { value: "connector", label: "Connector" },
] as const;
export type Variant = (typeof VARIANTS)[number]["value"];

const blank: Frame = { source: "-", capture: "-", warehouse: "-", reader: "-", fresh: "-" };

/** What each box says at each step, for one variant. A value is at most 100 characters: three lines at 390 px, with the box height fixed (stage.tsx). */
function steps(variant: Variant): readonly Frame[] {
  const connector = variant === "connector";
  const cap = connector ? "connector" : "loader";
  const log = connector ? "its journal tables" : "the change log";
  const apply = connector ? "merge" : "task";
  const wait = connector ? "a merge every 60 s" : "a run every 60 s";
  const idle = `the ${apply} applies what it has, then finds nothing new and stays green`;
  return [
    // Budget: ride r9 ends at 10:00:00.
    {
      source: "r9 ended: update at position 120 committed at 10:00:00",
      capture: "allowed 5 s to read the log and 40 s to write it",
      warehouse: "allowed 105 s: the 60 s interval plus a 45 s run",
      reader: "allowed 30 s: the reader's refresh",
      fresh: "0 s of 300 s used; the budget ends at 10:05:00",
    },
    {
      source: "r9 ended: update at position 120 committed at 10:00:00",
      capture: `${cap} read r9 at 10:00:05 (hop 1, 5 s)`,
      warehouse: "allowed 105 s: the 60 s interval plus a 45 s run",
      reader: "allowed 30 s: the reader's refresh",
      fresh: "5 s of 300 s used",
    },
    {
      source: "r9 ended: update at position 120 committed at 10:00:00",
      capture: `${cap} wrote r9 to ${log} at 10:00:45 (hop 2, 40 s)`,
      warehouse: "allowed 105 s: the 60 s interval plus a 45 s run",
      reader: "allowed 30 s: the reader's refresh",
      fresh: "45 s of 300 s used",
    },
    {
      source: "r9 ended: update at position 120 committed at 10:00:00",
      capture: `${cap} wrote r9 to ${log} at 10:00:45 (hop 2, 40 s)`,
      warehouse: `${apply} applied r9 at 10:02:30 (hop 3, 105 s): ${wait}, then a run of 45 s`,
      reader: "allowed 30 s: the reader's refresh",
      fresh: "150 s of 300 s used",
    },
    {
      source: "r9 ended: update at position 120 committed at 10:00:00",
      capture: `${cap} wrote r9 to ${log} at 10:00:45 (hop 2, 40 s)`,
      warehouse: `${apply} applied r9 at 10:02:30 (hop 3, 105 s): ${wait}, then a run of 45 s`,
      reader: "refreshed at 10:03:00 (hop 4, 30 s): r9 shows as ended",
      fresh: "180 s of 300 s used; the margin is 120 s",
    },
    // First copy: 400 GB at 100 MB a second.
    {
      source: "slot created: snapshot exported at P0; every later change stays in the slot",
      capture: "about to copy 400 GB at 100 MB a second: 4,000 s",
      warehouse: "control row: loading; nothing is applied yet",
      reader: "sees not loaded, never zero rows",
      fresh: "not live yet; the budget counts once the table is live",
    },
    {
      source: "60 a second kept arriving: 240,000 changes, 240 MB of log held by the slot",
      capture: connector ? "snapshot load done: 400 GB in 4,000 s, every row stored at P0" : "our task run copied 400 GB in 4,000 s, rows at P0; its time limit is above 4,000 s",
      warehouse: "control row: loading; a backlog of 240,000 changes waits",
      reader: "still sees not loaded",
      fresh: "not live yet; the budget counts once the table is live",
    },
    {
      source: "60 a second kept arriving: 240,000 changes, 240 MB of log held by the slot",
      capture: connector ? "snapshot load done: 400 GB in 4,000 s, every row stored at P0" : "our task run copied 400 GB in 4,000 s, rows at P0; its time limit is above 4,000 s",
      warehouse: "one run applies the 240,000 changes: 45 s of fixed work plus 80 s at 3,000 a second, 125 s",
      reader: "still sees not loaded",
      fresh: "not live yet; the budget counts once the table is live",
    },
    {
      source: "60 a second kept arriving: 240,000 changes, 240 MB of log held by the slot",
      capture: connector ? "snapshot load done: 400 GB in 4,000 s, every row stored at P0" : "our task run copied 400 GB in 4,000 s, rows at P0; its time limit is above 4,000 s",
      warehouse: "control row: live, set by the first run after the copy committed",
      reader: "sees the table; the control row says live",
      fresh: "inside the budget from here: the worst case is 180 s",
    },
    // Capture down: six hours at the 60 a second peak.
    {
      source: "60 a second at the peak; the slot keeps the log, 60 KB a second more on disk",
      capture: "down since 12:00:00",
      warehouse: idle,
      reader: "newest heartbeat shown is from 12:00:00",
      fresh: "the heartbeat ages 1 s every second; alert at 240 s, page at 300 s",
    },
    {
      source: "18,000 changes held after 5 minutes",
      capture: "down since 12:00:00",
      warehouse: idle,
      reader: "the view shows stale: the newest heartbeat is 300 s old",
      fresh: "300 s: over budget, the page fires; the alert at 240 s fired at 12:04:00",
    },
    {
      source: "6 hours at 60 a second: 1,296,000 changes, 1.296 GB of log held",
      capture: `${cap} restarts and reads on from the slot`,
      warehouse: "backlog 1,296,000 changes; 3,000 a second applied against 60 arriving",
      reader: "still stale, with the heartbeat of 12:00:00",
      fresh: "the gap is 6 hours; it closes at 2,940 a second",
    },
    {
      source: "6 hours at 60 a second: 1,296,000 changes, 1.296 GB of log held",
      capture: `${cap} restarts and reads on from the slot`,
      warehouse: "440.8 s at the marginal rate; run by run, two runs end about 595 s after the restart",
      reader: "the heartbeat is current again, and the view shows live",
      fresh: "inside 300 s about 10.4 minutes after the restart, with the 30 s reader refresh",
    },
  ];
}

const same = (a: Frame, b: Frame, id: Box) => a[id] === b[id];
const framesOf = (variant: Variant): readonly { frame: Frame; focus: readonly Box[] }[] => {
  const all: readonly Frame[] = [blank, ...steps(variant)];
  /** What is on screen at each step; frame 0 is "nothing yet". The focus is the boxes whose text differs from the step before. */
  return all.map((frame, i) => ({ frame, focus: i === 0 ? [] : BOXES.map((b) => b.id).filter((id) => !same(all[i - 1], frame, id)) }));
};
export const FRAMES: Record<Variant, ReturnType<typeof framesOf>> = { task: framesOf("task"), connector: framesOf("connector") };

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["Committed", "10:00:00. Ride r9 ends: its update commits in the source at position 120.", "budget"],
  ["Read", "10:00:05. The capture reads the change from the log: hop 1, 5 s.", "budget"],
  ["Written", "10:00:45. The change is stored where the apply step reads it: hop 2, 40 s.", "budget"],
  ["Applied", "10:02:30. The apply step writes it to the current table: hop 3, 105 s.", "budget"],
  ["Worst case", "10:03:00. A reader sees r9 ended: 180 s used, 120 s of margin.", "budget"],
  ["Slot", "08:00:00. A new slot exports a snapshot at P0, and the table is loading.", "copy"],
  ["Copied", "09:06:40. The copy of 400 GB ends after 4,000 s, every row stored at P0.", "copy"],
  ["Catch-up", "The first run after the copy applies 240,000 changes: 45 s fixed plus 80 s.", "copy"],
  ["Live", "That run commits and turns the table live, about 2 minutes after the copy.", "copy"],
  ["Capture stops", "12:00:00. Capture stops. The source keeps committing and the slot keeps the log.", "outage"],
  ["Over budget", "12:05:00. The heartbeat is 300 s old: readers see stale, and the page fires.", "outage"],
  ["Restart", "18:00:00. Capture restarts after 6 hours: 1,296,000 changes wait.", "outage"],
  ["Drained", "7.3 minutes at the marginal rate; run by run, back inside 300 s after 10.4 minutes.", "outage"],
] as const;

export const CAPTIONS = STEPS.map(([, text]) => text);

const PHASES = [
  { id: "budget", label: "Budget" },
  { id: "copy", label: "First copy" },
  { id: "outage", label: "Capture down" },
];

const scene: Scene = {
  id: "replicate-oltp-to-lake",
  name: "A ride, the first copy and an outage",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// The cast is safe: there are always three phases.
export const trace: Trace = {
  ...base,
  phases: PHASES as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: STEPS[i][2] })) as Trace["steps"],
};
