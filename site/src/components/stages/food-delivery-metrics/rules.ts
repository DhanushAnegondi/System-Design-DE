// The arithmetic of the food delivery question (content/claims/g9.md, claims 1 to 3, 11, 12, 14 to 17). Nothing is run:
// every figure comes from the stated assumptions below.

export const ORDERS = 120_000;
/** Assumed: the share of orders cancelled before delivery. */
export const CANCEL_RATE = 0.04;
export const COURIERS = 15_000;
/** Assumed: couriers on shift in the peak hours, and minutes a delivery keeps its courier busy. */
export const ON_SHIFT_PEAK = 12_000;
export const BUSY_MINUTES = 20;
/** Assumed: the share of orders in the three peak hours. */
export const PEAK_SHARE = 0.6;
export const PEAK_HOURS = 3;
export const DEDUP_HOURS = 2;
export const KEY_BYTES = 200;
export const WINDOW_MINUTES = 5;

export const cancelled = (orders: number, rate: number) => Math.round(orders * rate);
export const delivered = (orders: number, rate: number) => orders - cancelled(orders, rate);
/** Delivered orders in one peak hour. */
export const peakDeliveredHour = (deliveredADay: number, share: number, hours: number) => (share * deliveredADay) / hours;
/** Busy minutes over on-shift minutes, both added across couriers first. */
export const utilisation = (deliveries: number, busyMinutes: number, onShift: number) => (deliveries * busyMinutes) / (onShift * 60);
/** 4 events per delivered order, 2 per cancelled order, 2 shift events per courier. */
export const orderEvents = (deliveredOrders: number, cancelledOrders: number) => deliveredOrders * 4 + cancelledOrders * 2;
export const eventsADay = (orderEventCount: number, couriers: number) => orderEventCount + couriers * 2;
/** Order events a second in the peak hours, to one decimal place. */
export const peakEventsPerSecond = (orderEventCount: number, share: number, hours: number) => Math.round(((share * orderEventCount) / (hours * 3600)) * 10) / 10;
export const dedupKeys = (perSecond: number, hours: number) => Math.round(perSecond * hours * 3600);
export const megabytes = (keys: number, bytes: number) => (keys * bytes) / 1_000_000;
export const windowsADay = (minutes: number) => (24 * 60) / minutes;

/** A ratio of totals and a mean of ratios, for [busy, on shift] pairs. */
export const ratioOfTotals = (pairs: readonly (readonly [number, number])[]) => pairs.reduce((s, [b]) => s + b, 0) / pairs.reduce((s, [, o]) => s + o, 0);
export const meanOfRatios = (pairs: readonly (readonly [number, number])[]) => pairs.reduce((s, [b, o]) => s + b / o, 0) / pairs.length;
export const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

export type Causes = { late: number; repeated: number; corrected: number };
/** What the daily path counts: the truth less the corrections made after delivery. */
export const dailyCount = (truth: number, c: Causes) => truth - c.corrected;
/** What the live path shows: the truth less late events, plus repeats counted again. */
export const liveCount = (truth: number, c: Causes) => truth - c.late + c.repeated;
/** The cause total of live minus daily: late lowers live, repeats raise it, corrections lower daily. */
export const explained = (c: Causes) => -c.late + c.repeated + c.corrected;
/** The share of the daily figure left unexplained, at most this fraction passes. */
export const TOLERANCE = 0.001;
export const allowedRemainder = (daily: number) => Math.floor(daily * TOLERANCE);

/** The latest start of the build for a finance deadline, as HH:MM. */
export const latestStart = (deadlineMinutes: number, buildMinutes: number) => {
  const t = deadlineMinutes - buildMinutes;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

export const SCALES = [1, 10, 100] as const;
