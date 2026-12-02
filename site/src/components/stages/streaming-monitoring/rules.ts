// The arithmetic and Flink defaults of content/claims/d7.md (claims 7, 18, 20 to 23 and the practice set).

/** Flink's default checkpoint timeout and tolerance (10 minutes, 0), and the walk's readings against them. */
export const CHECKPOINT = { timeoutMinutes: 10, toleranceDefault: 0, lastDoneMinutesAgo: 8, waitingMinutes: 7 } as const;

/** Records that wait after a stop, at a steady input rate. */
export const backlog = (ratePerSecond: number, stopSeconds: number) => ratePerSecond * stopSeconds;

/** Seconds a count of records is worth at one rate. */
export const secondsToDrain = (records: number, ratePerSecond: number) => records / ratePerSecond;

/** Seconds to work off a backlog while input keeps arriving; Infinity when capacity does not exceed the input. */
export const drainSeconds = (records: number, capacity: number, input: number) => (capacity > input ? records / (capacity - input) : Infinity);

/** Estimated age of the oldest unread record, assuming the input rate was steady since it was written. */
export const ageOfOldestUnread = (records: number, inputPerSecond: number) => records / inputPerSecond;

export const stateBytes = (keys: number, bytesPerKey: number) => keys * bytesPerKey;

/** Seconds to write bytes at megabytes (10^6 bytes) a second. */
export const writeSeconds = (bytes: number, megabytesPerSecond: number) => bytes / 1e6 / megabytesPerSecond;

/** Further failed checkpoints the job survives before it fails over, given the tolerated number and those used. */
export const failsOverAfter = (tolerated: number, failed: number) => Math.max(0, tolerated + 1 - failed);
