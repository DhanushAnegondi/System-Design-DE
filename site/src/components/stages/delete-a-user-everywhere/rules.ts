// The arithmetic of the deletion question (content/claims/g7.md, claims 6, 8, 13, 14, 19, 20 and 21). Nothing is run:
// every figure and date comes from the stated assumptions below. Dates are UTC in a year with no leap day in the range.

export const RIDERS = 1_000_000;
/** Assumed: the share of riders who ask to be deleted in a month. */
export const ASK_RATE = 0.0005;
/** The registry holds 15 copies; 14 have a step and a check, and query history is an exception. */
export const REGISTERED = 15;
export const WITH_STEP = 14;
/** The last deletable clock, the logs, ends 17 days after a request of 1 March. */
export const OPEN_DAYS = 17;
export const MONTH_DAYS = 30;
export const SCALE = 10;

export const requestsAMonth = (riders: number, rate: number) => Math.round(riders * rate);
export const requestsADay = (perMonth: number) => Math.round((perMonth / MONTH_DAYS) * 10) / 10;
export const copySteps = (requests: number, copies: number) => requests * copies;
export const openAtOnce = (requests: number, days: number) => Math.round((requests * days) / MONTH_DAYS);
/** A check for each request and copy, instead of one pass a copy over every open id. */
export const perRequestChecks = (open: number, copies: number) => open * copies;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** A moment in the example year; month is 1 for January. */
export const at = (month: number, day: number, hour = 0, minute = 0) => Date.UTC(2027, month - 1, day, hour, minute);
export const plusDays = (t: number, days: number) => t + days * DAY;
export const plusHours = (t: number, hours: number) => t + hours * HOUR;
export const plusMinutes = (t: number, minutes: number) => t + minutes * 60_000;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "15 March 10:05". */
export const stamp = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

/** The request of the example and the 30 day deadline. */
export const REQUEST = at(3, 1, 10, 0);
export const DEADLINE = plusDays(REQUEST, 30);

/** A Kafka event: a log file is deleted after it rolls (168 hours) and then waits out retention (168 hours); the broker checks every 5 minutes and the file delete delay is 1 minute. */
export const kafkaRemoved = (event: number) => plusMinutes(plusHours(event, 168 + 168), 5 + 1);
/** Fail-safe ends after Time Travel and the 7 day Fail-safe, counted from the delete. */
export const failSafeEnds = (deleted: number, timeTravelDays: number) => plusDays(deleted, timeTravelDays + 7);
/** A CloudWatch event is deleted up to 72 hours after it reaches its retention. */
export const logDeletedBy = (event: number, retentionDays: number) => plusHours(plusDays(event, retentionDays), 72);
export const reachesRetention = (event: number, retentionDays: number) => plusDays(event, retentionDays);
/** A point-in-time restore to a moment before the delete stays possible for the retention period. */
export const restoreEnds = (deleted: number, retentionDays: number) => plusDays(deleted, retentionDays);
/** The last backup taken before the delete is needed until the restore window passes the next daily backup. */
export const lastBackupGoes = (deleted: number, retentionDays: number, backupHour: number) => {
  let next = Math.floor(deleted / DAY) * DAY + backupHour * HOUR;
  while (next <= deleted) next += DAY;
  return plusDays(next, retentionDays);
};
