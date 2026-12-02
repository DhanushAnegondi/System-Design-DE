// The arithmetic of the observability question (content/claims/g14.md, claims 12, 13 and 15). Nothing is run: every
// figure comes from the stated assumptions below.

export const HOURLY = 400;
export const DAILY = 100;
export const PIPELINES = HOURLY + DAILY;
/** Assumed attempts a period needs on average. */
export const ATTEMPTS = 1.1;
/** Assumed: one period in this many is late, each with its own cause. */
export const LATE_ONE_IN = 200;
/** Assumed: pipelines whose page tier is 1, of 500. */
export const TIER_ONE = 60;

export const periodsADay = (hourly: number, daily: number) => hourly * 24 + daily;
export const runRowsAYear = (perDay: number, attempts: number) => Math.round(perDay * 365 * attempts);
export const lateNotices = (perDay: number) => perDay / LATE_ONE_IN;
/** Late periods that page, if lateness is spread evenly over the pipelines. */
export const pages = (notices: number, tierOne: number, pipelines: number) => (notices * tierOne) / pipelines;

/** The most periods an objective lets be late: a period count minus the least that must be on time. */
export const mayBeLate = (periods: number, objective: number) => periods - Math.ceil(periods * objective - 1e-9);
/** On time out of due, as a share with one decimal. */
export const share = (onTime: number, periods: number) => `${Math.round((onTime / periods) * 1000) / 10}%`;
