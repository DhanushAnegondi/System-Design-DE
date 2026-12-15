// Ad a17 on 14 March: one minute counted live, a retried click, a click that is late for the live count and counted in the bill,
// the day closing and a version 2 (content/claims/g13.md, claims 5, 7, 12 to 17 and the capture plan). A simulation of the sheet's
// arithmetic: every figure comes from the claims, nothing is run. The ready frame is "nothing yet".
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

export const BOXES = [
  { id: "live", title: "Dashboard, ad a17" },
  { id: "bill", title: "Bill, ad a17 on 14 March" },
  { id: "day", title: "The day, 14 March" },
] as const;
export type Box = (typeof BOXES)[number]["id"];
export type Frame = Record<Box, string>;

export const VARIANTS = [
  { value: "raw", label: "Raw rows (ours)" },
  { value: "stream", label: "Stream count" },
] as const;
export type Variant = (typeof VARIANTS)[number]["value"];

const blank: Frame = { live: "-", bill: "-", day: "-" };

const unchanged = "unchanged: the live count is never the bill";

// A value is at most 100 characters: three lines in a box at 390 px, with the box height fixed (stage.tsx).
const STEPS: Record<Variant, readonly Frame[]> = {
  raw: [
    { live: "10:20: 1,180 impressions, 13 clicks, provisional", bill: "nothing yet: the day is counted after it closes", day: "provisional: events of 14 March keep arriving" },
    { live: "13 clicks: the second copy has the same event id and is dropped", bill: "the raw table holds both receipts; the recount keeps one row for the event id", day: "provisional: events of 14 March keep arriving" },
    { live: "still 13 clicks; the late click goes to a side output: late count 1", bill: "the late click is a raw row received within 24 hours: it will be billed", day: "provisional: events of 14 March keep arriving" },
    { live: unchanged, bill: "waiting for the manifest check, then the recount", day: "cutoff passed, 16 March 02:00: a later event is never billed" },
    { live: unchanged, bill: "version 1: 1,200,000 impressions, 14,000 clicks, 8,000.00", day: "final: version 1, with the snapshot id of the raw table" },
    { live: unchanged, bill: "version 1 is still 8,000.00 until the nightly run", day: "still final: the nightly run finds the corrected manifest and 150 receipts, then restates" },
    { live: unchanged, bill: "version 2: 14,150 clicks, 8,060.00. Invoiced 8,000.00: +60.00 on the next invoice", day: "restated: version 2 is current, version 1 is kept, invoice 1 is not edited" },
  ],
  stream: [
    { live: "10:20: 1,180 impressions, 13 clicks, provisional", bill: "the bill adds up the live counts: 1,180 impressions, 13 clicks so far", day: "no state: the stream has no day to close" },
    { live: "13 clicks: the second copy has the same event id and is dropped", bill: "13 clicks: the dropped copy is not billed", day: "no state: the stream has no day to close" },
    { live: "still 13 clicks; the late click goes to a side output: late count 1", bill: "never counted: the stream dropped the late click, so it is never billed", day: "no state: the stream has no day to close" },
    { live: unchanged, bill: "the live total is the bill; nothing recounts it", day: "no cutoff: nothing compares the stream with the events received" },
    { live: unchanged, bill: "invoice: 1,196,400 impressions, 0.30 percent under the 1,200,000 received", day: "no version: a closed day cannot be restated" },
    { live: unchanged, bill: "the 150 replayed clicks are hours late: dropped live, so never billed", day: "no version: a closed day cannot be restated" },
    { live: unchanged, bill: "the bill stays 150 clicks short: no version, no adjustment", day: "no version: a closed day cannot be restated" },
  ],
};

const framesOf = (variant: Variant): readonly { frame: Frame; focus: readonly Box[] }[] => {
  const all: readonly Frame[] = [blank, ...STEPS[variant]];
  /** What is on screen at each step; frame 0 is "nothing yet". The focus is the boxes whose text differs from the step before. */
  return all.map((frame, i) => ({ frame, focus: i === 0 ? [] : BOXES.map((b) => b.id).filter((id) => all[i - 1][id] !== frame[id]) }));
};
export const FRAMES: Record<Variant, ReturnType<typeof framesOf>> = { raw: framesOf("raw"), stream: framesOf("stream") };

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3). A caption says the event, not our outcome, so the same words serve both variants.
const SHEET = [
  ["Counted", "10:21:10. Minute 10:20 of ad a17 is counted: 1,180 impressions and 13 clicks, provisional.", "live"],
  ["Retried", "A click is sent again with its event id. The stream keeps the id, so it counts once.", "live"],
  ["Late click", "10:26:30. A click of 10:20:40 arrives: too late for the live count, kept in raw.", "live"],
  ["Cutoff", "16 March 02:00. Our cutoff for events of 14 March passes; a stream count has none.", "close"],
  ["Billed", "16 March 03:00. The bill for 14 March is worked out.", "close"],
  ["Replay", "A collector corrects its manifest and replays 150 clicks received before 16 March 02:00.", "correct"],
  ["After the replay", "Last, the replayed clicks reach the bill only when it is counted from the raw rows.", "correct"],
] as const;

export const CAPTIONS = SHEET.map(([, text]) => text);

const PHASES = [
  { id: "live", label: "Live count" },
  { id: "close", label: "Closing the day" },
  { id: "correct", label: "Correction" },
];

const scene: Scene = {
  id: "ad-click-aggregation",
  name: "Ad a17 on 14 March",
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
