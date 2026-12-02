// The arithmetic of the replication question (content/claims/g10.md, claims 3, 4, 5, 7, 10, 17, 18, 21 and 23). Nothing is
// run: every per-hop time, rate and size is an assumed input, stated here once.

/** The freshness budget in seconds. */
export const BUDGET = 300;
/** Worst case of each hop in seconds: the capture reads the log, the capture batches and writes, the apply interval and run are separate, a reader refreshes. */
export const READ = 5;
export const WRITE = 40;
export const APPLY_INTERVAL = 60;
export const APPLY_RUN = 45;
export const REFRESH = 30;
export const HOPS = [
  { id: "read", seconds: READ },
  { id: "write", seconds: WRITE },
  { id: "apply", seconds: APPLY_INTERVAL + APPLY_RUN },
  { id: "refresh", seconds: REFRESH },
] as const;

/** The worst case from commit to a reader, for a task that runs every `interval` seconds and takes `run` seconds. */
export const worstCase = (interval: number, run: number) => READ + WRITE + (interval + run) + REFRESH;
export const margin = (interval: number, run: number) => BUDGET - worstCase(interval, run);
/** One failed run costs one more interval. */
export const afterFailedRuns = (interval: number, run: number, failed: number) => worstCase(interval, run) + failed * interval;

/** Assumed: the table, the peak and average change rates, the log written per change, the copy and apply rates. */
export const TABLE_GB = 400;
export const PEAK = 60;
export const AVERAGE = 7;
export const KB_PER_CHANGE = 1;
export const COPY_MB_PER_SECOND = 100;
export const APPLY_PER_SECOND = 3_000;
export const WINDOW_HOURS = 72;

export const copySeconds = (gb: number, mbPerSecond: number) => (gb * 1_000) / mbPerSecond;
/** Changes that arrive in `seconds` at `rate` a second. */
export const backlog = (rate: number, seconds: number) => rate * seconds;
/** Gigabytes of log held for `changes` at `kb` each. */
export const logGB = (changes: number, kb = KB_PER_CHANGE) => (changes * kb) / 1_000_000;
export const logMB = (changes: number, kb = KB_PER_CHANGE) => (changes * kb) / 1_000;
/** Time to drain a backlog while new changes keep arriving; no answer when the apply rate is not above the arrival rate. */
export const drainSeconds = (waiting: number, apply: number, arrive: number) => (apply > arrive ? waiting / (apply - arrive) : null);
/** One decimal, as the page prints it. */
export const one = (n: number) => Math.round(n * 10) / 10;
export const minutes = (seconds: number) => one(seconds / 60);

/** With each run's 45 s of fixed work counted: a run of the whole backlog, then a run of what arrived meanwhile. */
export const runSeconds = (changes: number) => APPLY_RUN + changes / APPLY_PER_SECOND;

export const SCALE_NOW = 1;
export const SCALE_10 = 10;
export const SCALE_100 = 100;

/** The warehouse is never idle at a 60 s cadence: 24 hours a day, 30 days, one credit an hour. */
export const CREDITS_NOW = 24 * 30;
export const CREDITS_AT_5_MIN = 216;
export const CREDIT_PRICE = 3;
export const extraCredits = () => CREDITS_NOW - CREDITS_AT_5_MIN;
export const extraDollars = () => extraCredits() * CREDIT_PRICE;

const pad = (n: number) => String(n).padStart(2, "0");
/** "10:02:30" from a number of seconds since midnight. */
export const hms = (seconds: number) => {
  const t = Math.round(seconds);
  return `${pad(Math.floor(t / 3600) % 24)}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`;
};
/** Seconds since midnight. */
export const clock = (h: number, m = 0, s = 0) => h * 3600 + m * 60 + s;
