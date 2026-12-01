// The arithmetic of content/claims/i2.md (claims 3 to 7, 17 to 19 and the practice set). Our design: a 2 hour age limit,
// a 99% goal over 30 days of one-minute periods, a page at a 1-hour burn of 14.4 and a ticket at a 3-day burn of 1.

export const SLO = { goalPercent: 99, windowDays: 30, maxAgeMinutes: 120, pageBurn: 14.4, pageWindow: 60, ticketBurn: 1, ticketWindow: 4320 } as const;

/** One-minute periods in a number of days. */
export const periods = (days: number) => days * 24 * 60;

/** Minutes that may be bad and still meet the goal: the error budget. */
export const budgetMinutes = (total: number, goalPercent: number) => Math.round((total * (100 - goalPercent)) / 100);

/** Error rate over the look-back window divided by (100% minus the goal). */
export const burnRate = (bad: number, window: number, goalPercent: number) => (bad * 100) / window / (100 - goalPercent);

/** Fewest bad minutes in the window that reach a burn rate. */
export const badNeeded = (burn: number, window: number, goalPercent: number) => Math.ceil((burn * (100 - goalPercent) * window) / 100);

/** Percent of the 30 day budget spent by a burn rate held for some hours. */
export const shareOfBudget = (burn: number, hours: number) => Math.round(((burn * hours) / (SLO.windowDays * 24)) * 100 * 100) / 100;

/** Hours a burn rate takes to spend the whole budget. */
export const hoursToSpend = (burn: number) => (SLO.windowDays * 24) / burn;

export type Stall = { minutes: number; bad: number; burn1h: number; burn3d: number; left: number; page: boolean; ticket: boolean };

/** A loader that stops after its last good publish, assuming data is current then and each minute is judged. */
export function stall(minutes: number): Stall {
  const budget = budgetMinutes(periods(SLO.windowDays), SLO.goalPercent);
  const bad = Math.max(0, minutes - SLO.maxAgeMinutes);
  const burn1h = burnRate(Math.min(bad, SLO.pageWindow), SLO.pageWindow, SLO.goalPercent);
  const burn3d = burnRate(Math.min(bad, SLO.ticketWindow), SLO.ticketWindow, SLO.goalPercent);
  return { minutes, bad, burn1h, burn3d, left: Math.max(0, budget - bad), page: burn1h >= SLO.pageBurn, ticket: burn3d >= SLO.ticketBurn };
}

/** Fewest workers that rebuild `days` days, `minutesPerDay` each and independent, inside what is left of the RTO. */
export const workersNeeded = (days: number, minutesPerDay: number, rtoMinutes: number, noticeMinutes: number) => Math.ceil((days * minutesPerDay) / (rtoMinutes - noticeMinutes));

/** Seconds to copy megabytes at megabytes a second. */
export const copySeconds = (megabytes: number, megabytesPerSecond: number) => megabytes / megabytesPerSecond;

/** Minutes between two clock times of one day, "HH:MM". */
export function minutesBetween(from: string, to: string) {
  const at = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  return at(to) - at(from);
}
