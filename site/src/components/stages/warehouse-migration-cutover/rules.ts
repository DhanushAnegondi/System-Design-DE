// The arithmetic of the migration question (content/claims/j2.md, claims 3, 6, 7, 14, 21, 24). Nothing is run: every volume, time and
// price is an assumed input, stated once here.

export const r2 = (n: number) => Math.round(n * 100) / 100;

export const PER_DAY = 500_000;
export const DAYS = 730;
export const ROW_BYTES = 120;
export const FILES_PER_BATCH = 24;
export const REGIONS = 20;
export const CUSTOMERS = 2_000_000;
export const PRICE = 3;
export const WINDOW_DAYS = 8;

export const orderRows = (perDay: number, days: number) => perDay * days;
export const bytesOf = (rows: number, rowBytes: number) => rows * rowBytes;
/** Megabytes of one hourly file, from the bytes of a day. */
export const fileMb = (dayBytes: number, files: number) => dayBytes / files / 1_000_000;

/** Credits billed for one run: the warehouse size in credits an hour, the minutes it ran, and the minute before auto-suspend. */
export const credits = (size: number, minutes: number, wait = 1) => (size * (minutes + wait)) / 60;
export const nightCredits = () => credits(1, 10) + credits(4, 25) + credits(1, 5);
export const nightCost = () => r2(nightCredits() * PRICE);
export const dualRunCost = (nights: number) => r2(nightCost() * nights);
export const historyCredits = () => 8 * 1 + 8 * 2;
export const storageGbMonth = (gb: number, perTb: number) => (gb / 1_000) * perTb;
export const warmInstanceCost = (nights: number, monthly: number) => (nights / 30) * monthly;
export const warmCompareCost = (nights: number) => nights * credits(1, 5) * PRICE;
export const wholeCost = (dual: number, history: number, warm: number, compare: number) => r2(dual + history + warm + compare);

/** Rows the old side reads for a compare: the window's orders, the day-and-region rows and every customer. */
export const nightlyCompareRows = (windowDays: number, perDay: number, groups: number, customers: number) => windowDays * perDay + groups + customers;
export const weeklyCompareRows = (orders: number, groups: number, customers: number) => orders + groups + customers;
export const readSeconds = (rows: number, rate: number) => rows / rate;

/** Nights the warm period lasts: the month end is at most the 31st batch after the cutover, 7 more settle it, 2 are spare. */
export const warmNights = (monthEnd: number, settle: number, spare: number) => monthEnd + settle + spare;
/** A rollback from cold: restore, then replay the missed batches one at a time, plus the next batch when the replay runs past its close. */
export function coldRollback(restoreHours: number, missed: number, nightMinutes: number) {
  const replay = (missed * nightMinutes) / 60;
  return { replay, hours: restoreHours + replay, withNext: restoreHours + replay + nightMinutes / 60 };
}
/** The clock time a rollback started at `start` hours past midnight ends, on the day after if it passes 24. */
export const endsAt = (start: number, duration: number) => {
  const total = start + duration;
  const clock = total % 24;
  const h = Math.floor(clock);
  return `${String(h).padStart(2, "0")}:${String(Math.round((clock - h) * 60)).padStart(2, "0")}`;
};

/** The limits of the scale section: the first multiple at which each fits no more. */
export const limitAt = (minutes: number, used: number) => minutes / used;
/** A 10-times night on the new side, in credits and in money. */
export const scaleNight = (times: number) => ({ credits: r2(nightCredits() * times), cost: r2(nightCost() * times) });

/** What the two engines show for one ratio of two whole numbers (practice 2). */
export const divide = (numerator: number, denominator: number) => ({ postgres: Math.trunc(numerator / denominator), snowflake: Number((numerator / denominator).toFixed(6)) });
/** The calendar day an instant falls on, for a session that is `behind` hours behind UTC (practice 3). */
export const dayInSession = (utcDay: number, utcHour: number, behind: number) => (utcHour - behind < 0 ? utcDay - 1 : utcDay);
