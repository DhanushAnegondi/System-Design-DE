// Day 14 March of the table app_logs: a minute landing, a late buffer, the day closing and compacting, the move to Standard-IA, the delete
// and the expiry (content/claims/j1.md, claims 7, 9, 11, 14 to 16, 18, 19 and the capture plan). A simulation of the sheet's arithmetic:
// every figure comes from the claims, nothing is run. The ready frame is "nothing yet".
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export const BOXES = [
  { id: "files", title: "Files of 14 March" },
  { id: "query", title: "A search and its snapshot" },
  { id: "keep", title: "The day, 14 March" },
] as const;
export type Box = (typeof BOXES)[number]["id"];
export type Frame = Record<Box, string>;

export const LAYOUTS = [
  { value: "service", label: "Day and service (ours)" },
  { value: "time", label: "Hour only" },
] as const;
export type Layout = (typeof LAYOUTS)[number]["value"];
export const TIERS = [
  { value: "ia", label: "Standard-IA (ours)" },
  { value: "std", label: "Standard" },
] as const;
export type Tier = (typeof TIERS)[number]["value"];

const blank: Frame = { files: "-", query: "-", keep: "-" };

const buffer = "a host's 3 hour buffer lands: one more file for each partition its lines touch";
const waiting = "complete through waits for that host's minutes, and no rows after it means not yet, never zero";
const final = "final: all 1,119,000 host-minute counts match their heartbeats, with the snapshot id";

/** A value is at most 100 characters: three lines in a box at 390 px, with the box height fixed (stage.tsx). */
const steps = (layout: Layout, tier: Tier): readonly Frame[] => {
  const service = layout === "service";
  const small = service ? "about 400 files of 0.69 MB land in each 60 second commit, about 576,000 files by midnight" : "about 24 files of 11.6 MB land in each 60 second commit, about 34,560 files by midnight";
  const swapped = service ? "compaction: 576,000 small files become about 746 to 1,145 of 512 MiB; the old ones wait for expiry" : "compaction: 34,560 small files become about 746 to 769 of 512 MiB; the old ones wait for expiry";
  const settled = service ? "the day is now about 746 to 1,145 files of 512 MiB; the old small files expired with their snapshots" : "the day is now about 746 to 769 files of 512 MiB; the old small files expired with their snapshots";
  return [
    {
      files: small,
      query: service ? "checkout, last 15 minutes: about 179 MB read, 0.9 s, and 2.1 s more to find complete through" : "checkout, last 15 minutes: about 3.6 GB read, 18 s, because every service's lines are in the hour",
      keep: tier === "ia" ? "provisional: lines of 14 March still arrive; 90 days kept, Standard-IA after day 30" : "provisional: lines of 14 March still arrive; 90 days kept, all of them in Standard",
    },
    { files: buffer, query: waiting, keep: "provisional: the buffered lines count under their own read minutes of 14 March" },
    { files: buffer, query: waiting, keep: final },
    { files: swapped, query: "a query that loaded its snapshot before reads the old files; a later one reads the new, never both", keep: final },
    {
      files: settled,
      query: tier === "ia" ? "same table, same snapshot rules: only the storage class of the day's objects changed" : "same table, same snapshot rules: the day's objects stay in Standard, so nothing changed",
      keep: tier === "ia" ? "about 14 April: 400 GB move to Standard-IA, 5.00 a month against 9.20; a scan pays 0.01 a GB" : "about 14 April: 400 GB stay in Standard, 9.20 a month, with no retrieval fee on a scan",
    },
    {
      files: "the run deletes the whole day by metadata only: no data file is rewritten, none leaves storage yet",
      query: "a query on the new snapshot no longer sees 14 March; one that loaded the old snapshot still can",
      keep: "deleted: gone from queries once Snowflake refreshes; the files wait for the old snapshots to expire",
    },
    { files: "expiry drops the last snapshot that holds them, and the files leave the bucket", query: "time travel to 14 March fails: an expired snapshot cannot be read", keep: "gone from storage: 14 March is nowhere in the table or the bucket" },
  ];
};

const framesOf = (layout: Layout, tier: Tier): readonly { frame: Frame; focus: readonly Box[] }[] => {
  const all: readonly Frame[] = [blank, ...steps(layout, tier)];
  /** What is on screen at each step; frame 0 is "nothing yet". The focus is the boxes whose text differs from the step before. */
  return all.map((frame, i) => ({ frame, focus: i === 0 ? [] : BOXES.map((b) => b.id).filter((id) => all[i - 1][id] !== frame[id]) }));
};
export const FRAMES: Record<`${Layout}-${Tier}`, ReturnType<typeof framesOf>> = {
  "service-ia": framesOf("service", "ia"),
  "service-std": framesOf("service", "std"),
  "time-ia": framesOf("time", "ia"),
  "time-std": framesOf("time", "std"),
};

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3). The same words serve every variant.
const SHEET = [
  ["Landed", "10:20. A search of the last 15 minutes of checkout: the layout sets how much it reads.", "landing"],
  ["Late buffer", "11:00. A host offline for 3 hours sends its buffer; its lines join 14 March.", "landing"],
  ["Closed", "15 March, about 07:40. Every host matches its heartbeats, so 14 March is final.", "closing"],
  ["Compacted", "That night compaction swaps the small files; a query sees one set, never both.", "closing"],
  ["Warm", "About 14 April. The day is 30 days old, and the tier choice sets its storage price.", "keeping"],
  ["Deleted", "13 June 07:30. The nightly run deletes 14 March: gone from queries, still in storage.", "keeping"],
  ["Expired", "By 16 June expiry frees the files, and 14 March is nowhere in storage.", "keeping"],
] as const;

export const CAPTIONS = SHEET.map(([, text]) => text);

const PHASES = [
  { id: "landing", label: "Landing" },
  { id: "closing", label: "Closing the day" },
  { id: "keeping", label: "Keeping" },
];

const scene: Scene = {
  id: "log-analytics-platform",
  name: "Day 14 March of app_logs",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...SHEET.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// The cast is safe: there are always three phases.
export const trace: Trace = {
  ...base,
  phases: PHASES as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: SHEET[i][2] })) as Trace["steps"],
};
