// Sizing from the assumed traffic in content/claims/h1.md, 1 KB = 1,000 bytes. Arithmetic only; nothing is run.
const TAPS = 20_000; // a second at the peak
const TAP_KB = 1;
const COPIES = 3;
const PER_CONSUMER = 2_000;
const BASKET_WRITES = 2_000;
const BASKET_KB = 2; // one write unit covers up to 1 KB
const PARTITION_UNITS = 1_000; // DynamoDB per-partition write maximum
const COUNTER_ADDS = 3_000;
const SHARDS = 10;
const ROUND_TRIP_MS = 2;

const tapsInMB = (TAPS * TAP_KB) / 1_000;
const consumers = TAPS / PER_CONSUMER;
const basketUnits = BASKET_WRITES * BASKET_KB;

export const SIZES = {
  tapsInMB,
  tapsWrittenMB: tapsInMB * COPIES,
  tapsDayTB: (tapsInMB * 86_400) / 1_000_000,
  consumers,
  partitions: consumers * 3,
  consumersAtTen: consumers * 10,
  basketUnits,
  basketPartitions: basketUnits / PARTITION_UNITS,
  itemWrites: PARTITION_UNITS / BASKET_KB,
  perShard: COUNTER_ADDS / SHARDS,
  syncCommits: 1_000 / ROUND_TRIP_MS,
};
