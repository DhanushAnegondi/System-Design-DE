// Sizing from the assumptions in content/claims/h3.md. Arithmetic only; nothing is run.
const READ_GIB = 500;
const BASE_MIB_PER_SECOND = 125; // gp3 baseline throughput
const FAST_MIB_PER_SECOND = 2_000; // gp3 provisioned maximum
const EVENTS_A_SECOND = 6_000;
const BATCH = 1_000;

const readMiB = READ_GIB * 1_024;
const baseSeconds = readMiB / BASE_MIB_PER_SECOND;
const fastSeconds = readMiB / FAST_MIB_PER_SECOND;

export const SIZES = {
  readMiB,
  baseSeconds,
  baseMinutes: Math.round(baseSeconds / 60),
  fastSeconds,
  fastMinutes: Math.round(fastSeconds / 60),
  events: EVENTS_A_SECOND,
  batchedPuts: EVENTS_A_SECOND / BATCH,
  fillMs: Math.round((BATCH / EVENTS_A_SECOND) * 1_000),
};

export const count = (n: number) => n.toLocaleString("en-US");
