// Sizing from the assumptions in content/claims/h2.md, 1 KB = 1,000 bytes. Arithmetic only; nothing is run.
const TICKETS = 20_000_000;
const ROW_BYTES = 500;
const REPORT_VALUES = 3;
const VALUE_BYTES = 8;
const SESSION_KB = 2;
const SESSION_READS = 40_000; // a second, when a big sale opens
const READ_UNIT_KB = 4; // one strongly consistent read a second, or two eventually consistent
const PARTITION_READ_UNITS = 3_000;
const COPY_MB_PER_SECOND = 50;

const wholeMB = (TICKETS * ROW_BYTES) / 1_000_000;
const strongUnits = Math.ceil(SESSION_KB / READ_UNIT_KB);

export const SIZES = {
  neededMB: (TICKETS * REPORT_VALUES * VALUE_BYTES) / 1_000_000,
  wholeGB: wholeMB / 1_000,
  // A Scan: eventually consistent, so half a unit for each 4 KB read.
  scanUnits: ((wholeMB * 1_000) / READ_UNIT_KB) * 0.5,
  sessionUnits: strongUnits * 0.5,
  sessionsUnits: SESSION_READS * strongUnits * 0.5,
  sessionsStrong: SESSION_READS * strongUnits,
  sessionPartitions: Math.ceil((SESSION_READS * strongUnits * 0.5) / PARTITION_READ_UNITS),
  copySeconds: wholeMB / COPY_MB_PER_SECOND,
  tenGB: (wholeMB * 10) / 1_000,
  tenMinutes: Math.round((wholeMB * 10) / COPY_MB_PER_SECOND / 60),
};

export const count = (n: number) => n.toLocaleString("en-US");
