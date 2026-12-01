// The rules of content/claims/f4.md that decide a minute or a number: the seam and who answers (claims 9 to 11, practice 1,
// 2 and 6), which minutes the lake closes (publish protocol), what a missing item means (missing is not zero), the sizing
// (claim 14) and the store arithmetic (practice 3 and 5). Times are minutes since midnight.

export const ALLOWANCE = 2;
export const WINDOW = 120;
const EXPIRY_MARGIN = 180;

/** Minutes since midnight for a clock time. */
export const at = (hour: number, minute: number) => hour * 60 + minute;

/** `10:24` for 624. */
export const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/**
 * The newest minute a lake run may close: the smallest of the partitions' newest event times, less the allowance.
 * A minute ends one minute later, so the last closed minute is one earlier again.
 */
export const closedThrough = (newestPerPartition: readonly number[], allowance = ALLOWANCE) => Math.min(...newestPerPartition) - allowance - 1;

/** A commit writes the larger of the newest entry among its ancestors and its own newest closed minute, so S never moves back. */
export const entryOf = (own: number, ancestors: readonly number[]) => Math.max(own, ...ancestors);

/** The seam: the minute after the entry. The lake answers before it, the serving store from it. */
export const seamOf = (entry: number) => entry + 1;

export const side = (minute: number, seam: number) => (minute < seam ? "lake" : "serving");

/** How many of `count` minutes from `from` each side answers. */
export function split(from: number, count: number, seam: number) {
  const lake = Math.min(count, Math.max(0, seam - from));
  return { lake, serving: count - lake };
}

/** Minutes in neither side: older than the serving window and not before the seam. */
export const inNeither = (seam: number, now: number, window = WINDOW) => Math.max(0, now - window - seam);

/** A missing item is zero up to the job's progress; after it the dashboard says still counting, or delayed once progress is over 2 minutes behind. */
export function shownFor(minute: number, progress: number, now: number) {
  if (minute <= progress) return "zero";
  return now - progress <= ALLOWANCE ? "still counting" : "delayed";
}

/** An item's expiry time: its minute plus 180 minutes, beyond the 120-minute window. */
export const expiresAt = (minute: number) => minute + EXPIRY_MARGIN;

export const writesPerMinute = (stations: number, firesPerMinute: number) => stations * firesPerMinute;
export const items = (stations: number, minutes: number) => stations * minutes;
export const megabytes = (count: number, bytes: number) => (count * bytes) / 1e6;
export const gigabytesPerYear = (megabytesPerDay: number) => (megabytesPerDay * 365) / 1000;
export const requestsPerSecond = (viewers: number, refreshSeconds: number) => viewers / refreshSeconds;
/** Queries a second a warehouse serves when it runs `concurrency` at once and each takes `seconds`. */
export const servedPerSecond = (concurrency: number, seconds: number) => concurrency / seconds;
export const seamLagMinutes = (parts: readonly number[]) => parts.reduce((sum, part) => sum + part, 0);
