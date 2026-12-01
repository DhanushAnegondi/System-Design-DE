// The queue walk and the sizing arithmetic of content/claims/e3.md. All rates and durations are our assumptions.

/** Dashboard queries a minute, seconds each, the warehouse's level, slots left beside the scan, minutes the scan runs. */
export const WALK = { perMinute: 30, seconds: 10, level: 8, besideScan: 4, scanMinutes: 10 } as const;

const finished = (slots: number) => (slots * 60) / WALK.seconds;
const grows = WALK.perMinute - finished(WALK.besideScan);
const drains = finished(WALK.level) - WALK.perMinute;

/** Dashboard queries waiting in the one shared warehouse, `minute` minutes after the scan starts. */
export function queued(minute: number) {
  const atEnd = grows * WALK.scanMinutes;
  return minute <= WALK.scanMinutes ? grows * minute : Math.max(0, atEnd - drains * (minute - WALK.scanMinutes));
}

/** The minute the queue is empty again. */
export const QUEUE_END = WALK.scanMinutes + (grows * WALK.scanMinutes) / drains;

/** Seconds a query arriving during the scan waits before it runs: those ahead of it, first come, first served. */
export const waitSeconds = (minute: number) => (queued(minute) * 60) / finished(WALK.besideScan);

/** Average queries in flight: arrival rate times duration. */
export const inFlight = (perMinute: number, seconds: number) => (perMinute / 60) * seconds;

/** Clusters at one for every 10 concurrent queries. */
export const clustersFor = (concurrent: number) => Math.ceil(concurrent / 10);
