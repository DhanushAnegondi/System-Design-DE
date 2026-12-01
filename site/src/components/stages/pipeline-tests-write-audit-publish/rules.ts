// The arithmetic of content/claims/d2.md (claims 21 and 22), and the assumptions it runs on.
export const RIDES_A_DAY = 2_000_000;
export const BYTES_A_RIDE = 200;
export const KEPT_ATTEMPTS = 3;
export const BACKFILL_DAYS = 365;
export const MINUTES_A_DAY = 4;
export const TENFOLD_RIDES = 10 * RIDES_A_DAY;

/** Bytes of the staging copies: each attempt holds the whole day, `rides` rows of `bytes` bytes. */
export const stagingBytes = (rides: number, bytes: number, attempts: number) => rides * bytes * attempts;

/** Minutes to backfill `days` days when one publisher takes `minutesPerDay` for each. */
export const backfillMinutes = (days: number, minutesPerDay: number) => days * minutesPerDay;
