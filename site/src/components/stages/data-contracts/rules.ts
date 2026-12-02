// The arithmetic of content/claims/d3.md (claims 22 and 23).

// The estimate's stated assumptions; the page text reads them from here.
export const RIDES_PER_DAY = 2_000_000;
export const BYTES_PER_RIDE = 200;
export const WINDOW_DAYS = 90;
export const CONSUMERS = 12;
export const PER_FORTNIGHT = 3;

/** Bytes of the second copy: the window's rides, each stored once more under the new version. */
export const extraCopy = (ridesPerDay: number, bytes: number, days: number) => ridesPerDay * bytes * days;

/** Fortnights a migration takes when `perFortnight` consumers move in each one. */
export const fortnights = (consumers: number, perFortnight: number) => Math.ceil(consumers / perFortnight);
