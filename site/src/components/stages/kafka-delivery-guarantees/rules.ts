// content/claims/c2.md: the diagnosis method and the two estimates. Arithmetic from stated assumptions, nothing measured.

/** One delivery row of the ledger writer: the fare and the position its record was read from. */
export type Delivery = readonly [fare: string, partition: number, offset: number];

/** What a keyed ledger holds, and which fares were read twice (one position) or written twice (several positions). */
export function locate(rows: readonly Delivery[]) {
  const fares = [...new Set(rows.map(([fare]) => fare))];
  const positions = (fare: string) => rows.filter(([f]) => f === fare).map(([, partition, offset]) => `${partition}:${offset}`);
  return {
    charges: fares.length,
    readTwice: fares.filter((fare) => new Set(positions(fare)).size < positions(fare).length),
    writtenTwice: fares.filter((fare) => new Set(positions(fare)).size > 1),
  };
}

/** Records processed but not yet committed, so redone after a crash. */
export const redone = (perSecond: number, seconds: number) => perSecond * seconds;

/** Seconds to clear a backlog while new records keep arriving; `capacity` must exceed `arriving`. */
export const catchUp = (backlog: number, capacity: number, arriving: number) => backlog / (capacity - arriving);

/** Fare ids made in `days` days at an average rate. */
export const fareIds = (perSecond: number, days = 1) => perSecond * 86_400 * days;
