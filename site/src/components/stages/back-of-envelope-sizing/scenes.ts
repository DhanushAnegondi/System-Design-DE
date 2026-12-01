// The whole sizing chain, computed from stated assumptions (content/claims/q1.md). Arithmetic only, nothing is run.
// Decimal units: 1 KB = 1,000 B. The two binary settings (Iceberg, Spark) keep their own byte values.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export const ASSUMED = {
  riders: 2_000_000,
  eventsPerRider: 100,
  eventBytes: 500,
  peakFactor: 5,
  retentionDays: 7,
  copies: 3,
  diskFull: 0.6,
  compression: 5,
  consumerRate: 1000,
} as const;

const SECONDS = 86_400;

/** Provisioned Amazon Kinesis Data Streams, per shard and second. */
export const KINESIS = { writeRecords: 1000, writeMB: 1, readMB: 2, readRecords: 2000, fill: 0.7 } as const;

export function size(times: number) {
  const a = ASSUMED;
  const riders = a.riders * times;
  const events = riders * a.eventsPerRider;
  const average = events / SECONDS;
  const peak = average * a.peakFactor;
  const peakMB = (peak * a.eventBytes) / 1e6;
  const dayGB = (events * a.eventBytes) / 1e9;
  const keptGB = dayGB * a.retentionDays;
  const copiesGB = keptGB * a.copies;
  const diskGB = copiesGB / a.diskFull;
  const writeShards = Math.max(Math.ceil(peak / KINESIS.writeRecords), Math.ceil(peakMB / KINESIS.writeMB));
  return {
    riders,
    events,
    average,
    peak,
    peakMB,
    dayGB,
    keptGB,
    copiesGB,
    diskGB,
    writeShards,
    headroomShards: Math.ceil(peak / (KINESIS.writeRecords * KINESIS.fill)),
    lakeDayGB: dayGB / a.compression,
    lakeYearTB: ((dayGB / a.compression) * 365) / 1000,
  };
}

export const n = (value: number) => Math.round(value).toLocaleString("en-US");
const one = (value: number) => (value >= 20 ? n(value) : String(Math.round(value * 10) / 10));
/** Gigabytes as GB under a terabyte, as TB from there. */
export const gb = (value: number) => (value >= 1000 ? `${one(value / 1000)} TB` : `${one(value)} GB`);
export const mb = (value: number) => `${one(value)} MB`;

/** The chain, one line for each step: what is multiplied, with units, and what comes out. */
export function lines(times: number) {
  const a = ASSUMED;
  const s = size(times);
  return [
    { id: "events", title: "Events a day", sum: `${n(s.riders)} riders x ${a.eventsPerRider} events`, result: `${n(s.events)} events` },
    { id: "average", title: "Average rate", sum: `events a day / ${n(SECONDS)} seconds`, result: `about ${n(s.average)} a second` },
    { id: "peak", title: "Peak rate", sum: `average x ${a.peakFactor}`, result: `about ${n(s.peak)} a second` },
    { id: "bytes", title: "Bytes", sum: `rate or daily total x ${a.eventBytes} bytes`, result: `about ${mb(s.peakMB)} a second at peak; ${gb(s.dayGB)} a day` },
    { id: "disk", title: "Disk", sum: `a day x ${a.retentionDays} days x ${a.copies} copies / ${a.diskFull}`, result: `${gb(s.keptGB)} kept; ${gb(s.copiesGB)} with copies; ${gb(s.diskGB)} of disk` },
  ];
}

// Captions name no figure, so they stay true at both sizes (the figures are on the lines).
export const STEPS = [
  { phase: "total", title: "Count a whole day", text: "Multiply the riders by what each one causes. Everything below starts here." },
  { phase: "rate", title: "Turn it into a rate", text: "Spread the day over its seconds. This is the average, not what the system must survive." },
  { phase: "rate", title: "Size from the busiest second", text: "Live parts must take the peak, so every slice count starts from this line." },
  { phase: "bytes", title: "Turn events into bytes", text: "The peak gives the speed to carry, and the daily total gives what gets stored." },
  { phase: "bytes", title: "Add what disk really needs", text: "Days kept, copies and spare room multiply the daily bytes many times over." },
] as const;

const scene: Scene = {
  id: "back-of-envelope-sizing",
  name: "One multiplication at a time",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s, i) => ({ id: `step-${i + 1}`, title: s.title, text: s.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "total", label: "Total" },
    { id: "rate", label: "Rates" },
    { id: "bytes", label: "Bytes and disk" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: STEPS[i].phase })) as typeof base.steps,
};
