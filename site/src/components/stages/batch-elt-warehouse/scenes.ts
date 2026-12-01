// Batch b-0129 on the night of 29 November, with a reader of the live schema at each step, on two nights: every test
// passes, or the test of daily_revenue fails at 01:19 (content/claims/f5.md, claims 10 to 12 and the publish protocol).
// Nothing here is a run: the times and counts are the example we state, and the batch ids come from rules.ts.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { batchId } from "./rules";

export type Night = "pass" | "fail";
export type Frame = { files: string; raw: string; build: string; swap: string; place: string };

const PREVIOUS = batchId(128);
const THIS = batchId(129);
const rows = "200,000 rows from the 24 named files, as the manifest says.";
const query = (batch: string) => `A dashboard query returns as of batch ${batch}`;

const ready: Frame = {
  files: "Nothing for 29 November yet",
  raw: `Raw holds batches up to ${PREVIOUS}. batch_log: ${PREVIOUS} published`,
  build: `Holds ${batchId(127)}, left by the last swap. The next build replaces it with a clone`,
  swap: query(PREVIOUS),
  place: query(PREVIOUS),
};
const landed: Frame = { ...ready, files: "24 hourly files, then the manifest at 01:00, which lists 200,000 rides" };
const loaded: Frame = { ...landed, raw: `${rows} batch_log: ${THIS} loaded` };
const building: Frame = {
  ...loaded,
  build: `A clone of analytics from 01:02, rebuilding: fct_rides holds ${THIS}, daily_revenue still ${PREVIOUS}`,
  place: `At 01:15 fct_rides is ${THIS} beside daily_revenue of ${PREVIOUS}: one page, two batches`,
};

/** What is on screen at each step on each night; frame 0 is the ready state. */
export const FRAMES: Record<Night, readonly Frame[]> = {
  pass: [
    ready,
    landed,
    loaded,
    building,
    {
      ...building,
      raw: `${rows} batch_log: ${THIS} built`,
      build: `All tests pass, so batch_info, built last, holds ${THIS}`,
      place: `Every model is ${THIS} now, but a reader could see the two batches mixed before`,
    },
    {
      ...building,
      raw: `${rows} batch_log: ${THIS} published`,
      build: `Holds ${PREVIOUS} again after the swap, kept for a rollback until the next build clones`,
      swap: `At 01:24 one swap made the new schema live. ${query(THIS)}`,
      place: "There was no publish step: each table became visible when its model finished",
    },
  ],
  fail: (() => {
    const failed: Frame = {
      ...building,
      raw: `${rows} batch_log: ${THIS} failed`,
      build: `The daily_revenue test fails at 01:19, so batch_info is skipped and still holds ${PREVIOUS}`,
      place: "The new fct_rides and the new daily_revenue that failed its test are both visible",
    };
    return [
      ready,
      landed,
      loaded,
      building,
      failed,
      { ...failed, swap: `No swap runs: a dashboard query still returns as of batch ${PREVIOUS}`, place: "No step holds the failed daily_revenue back: it stays visible" },
    ];
  })(),
};

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3). Both nights share it.
const STEPS = [
  ["Land the files", "The exporter writes 24 hourly files, then the manifest last."],
  ["Load the batch", "COPY loads only the files the manifest names, then the rows are counted."],
  ["Build off to the side", "dbt builds in a clone of the live schema, where an in-place build writes the live one."],
  ["Test the build", "Tests run as models build, and a failure skips batch_info, which is built last."],
  ["Publish in one step", "The swap runs only when the build schema's batch_info holds the batch."],
] as const;

const scene: Scene = {
  id: "batch-elt-warehouse",
  name: "One batch through the warehouse",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
const PHASES = ["land", "land", "build", "build", "publish"];
export const trace: Trace = {
  ...base,
  phases: [{ id: "land", label: "Land and load" }, { id: "build", label: "Build and test" }, { id: "publish", label: "Publish" }] as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: PHASES[i] })) as Trace["steps"],
};
