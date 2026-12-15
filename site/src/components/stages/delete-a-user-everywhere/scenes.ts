// Rider u42's request through the copies and their clocks (content/claims/g7.md, claims 20 and 17). A simulation of the
// sheet's arithmetic: every date comes from the claims, nothing is run. The ready frame is "nothing yet".
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export const BOXES = [
  { id: "request", title: "The request" },
  { id: "gone", title: "Hidden or removed now" },
  { id: "next", title: "Next clock to end" },
] as const;
export type Box = (typeof BOXES)[number]["id"];

export type Frame = Record<Box, string>;

const blank: Frame = { request: "-", gone: "-", next: "-" };

// A value is at most 100 characters: three lines in a box at 390 px, with the box height fixed (stage.tsx).
const STEPS: readonly { title: string; caption: string; phase: string; frame: Frame }[] = [
  {
    title: "Requested",
    caption: "1 March 10:00. The account is closed to new writes and u42 goes on the deletion list.",
    phase: "hidden",
    frame: { request: "open: the account is closed and u42 is on the deletion list", gone: "nothing yet", next: "app database 10:02, lake 10:05, Snowflake 10:10" },
  },
  {
    title: "Hidden",
    caption: "1 March 10:10. Hidden in the app database, cache, lake and warehouse. Other copies wait.",
    phase: "hidden",
    frame: {
      request: "open: waiting for loads that started before 10:00",
      gone: "hidden: app database, cache, search 10:02; lake 10:05; Snowflake tables and copies 10:10",
      next: "cache key deleted again 10:12 and checked 10:22; vacuum by 10:30",
    },
  },
  {
    title: "Closed",
    caption: "1 March 10:30. The old versions are vacuumed and the request closes. The rider is told.",
    phase: "hidden",
    frame: {
      request: "closed: no earlier load is still running (assumed); the rider is told it is hidden",
      gone: "removed: the app database's old versions, after the transactions open at 10:02 have ended",
      next: "2 March: raw files rewritten, persisted query results gone",
    },
  },
  {
    title: "Raw files",
    caption: "2 March. Raw files are written again without u42 and the old versions deleted by id.",
    phase: "clocks",
    frame: {
      request: "closed: daily checks run for every copy",
      gone: "removed: raw files rewritten, old versions deleted by id; persisted query results gone",
      next: "7 March lake files, 9 March Fail-safe; Kafka events not before 8 March",
    },
  },
  {
    title: "Fail-safe",
    caption: "9 March 10:10. Fail-safe ends. Lake files went on 7 March; Kafka still holds events.",
    phase: "clocks",
    frame: {
      request: "closed: daily checks run for every copy",
      gone: "removed: lake table files 7 March 02:00, Fail-safe ended 9 March 10:10",
      next: "15 and 16 March: Kafka, search snapshots, database backups",
    },
  },
  {
    title: "Three clocks",
    caption: "15 and 16 March. Kafka, old search snapshots and database backups reach their clocks.",
    phase: "clocks",
    frame: {
      request: "closed: daily checks run for every copy",
      gone: "removed: Kafka events (last at 09:59) by 10:05, search snapshots 11:00, backups 16 March 03:00",
      next: "18 March 10:00: application logs",
    },
  },
  {
    title: "Last clock",
    caption: "18 March 10:00. The last deletable clock, application logs, ends. Daily checks go on.",
    phase: "clocks",
    frame: {
      request: "closed: daily checks run for every copy",
      gone: "removed: application logs, the last clock of a deletable copy",
      next: "the checks, until the daily margin has passed",
    },
  },
  {
    title: "Complete",
    caption: "Complete: about 18 March plus the check margin, 13 days before the 31 March deadline.",
    phase: "done",
    frame: {
      request: "complete: the rider is told again; the record keeps the id, dates and outcomes",
      gone: "every deletable copy is removed and verified; query history is the exception",
      next: "none: query history stays shown for one year, an exception with an owner",
    },
  },
];

const ALL: readonly Frame[] = [blank, ...STEPS.map((s) => s.frame)];
/** What is on screen at each step; frame 0 is "nothing yet". The focus is the boxes whose text differs from the step before. */
export const FRAMES: readonly { frame: Frame; focus: readonly Box[] }[] = ALL.map((frame, i) => ({
  frame,
  focus: i === 0 ? [] : BOXES.map((b) => b.id).filter((id) => ALL[i - 1][id] !== frame[id]),
}));

export const CAPTIONS = STEPS.map((s) => s.caption);

const PHASES = [
  { id: "hidden", label: "Hidden" },
  { id: "clocks", label: "Clocks run" },
  { id: "done", label: "Complete" },
];

const scene: Scene = {
  id: "delete-a-user-everywhere",
  name: "u42's request and the clocks",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map((s, i) => ({ id: `s${i + 1}`, title: s.title, text: s.caption, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// The cast is safe: there are always three phases.
export const trace: Trace = {
  ...base,
  phases: PHASES as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: STEPS[i].phase })) as Trace["steps"],
};
