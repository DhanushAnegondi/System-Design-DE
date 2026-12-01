// The arithmetic of content/claims/d1.md (claims 20 to 22). Rows read when a check scans the rides it names.

export const RIDES_A_DAY = 2_000_000;
export const CHECK_COUNT = 5;
export const DAYS_A_YEAR = 365;

/** Rows read in one night when `scans` passes each read the same number of rides. */
export const rowsRead = (scans: number, rides = RIDES_A_DAY) => scans * rides;
