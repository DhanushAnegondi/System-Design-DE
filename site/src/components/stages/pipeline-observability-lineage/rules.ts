// The arithmetic of content/claims/d6.md (claims 18 and 19), and the assumptions it runs on.
export const JOBS = 200;
export const RUNS_A_DAY = 24;
export const DAYS_A_YEAR = 365;
export const ATTEMPTS_A_RUN = 1.1;
export const DATASETS_A_ATTEMPT = 3;
export const LATE_TABLES = 12;

/** Run rows in a year: `jobs` jobs, `perDay` runs a day each, `attempts` attempts a run on average. */
export const runRows = (jobs: number, perDay: number, days: number, attempts: number) => Math.round(jobs * perDay * days * attempts);

/** Dataset rows (inputs plus outputs) for `runs` run rows, `perRun` of them each. */
export const datasetRows = (runs: number, perRun: number) => runs * perRun;

/** Pages for one upstream failure that makes `late` tables late: one per table plus the failed job, or one per cause. */
export const pages = (late: number, grouped: boolean) => (grouped ? 1 : late + 1);
