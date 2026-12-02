// content/claims/c4.md: the stage's window rule and the sizing. Event times are minutes past the hour; no example
// lands exactly on a window edge.

export type Arrival = { id: string; at: number };
export type Rules = { size: number; bound: number; lateness: number };
export type Slot = { count: number; result: number | null; deleted: boolean };

/** Where the job stands after these arrivals, one input, the watermark moving after every event. */
export function replay(arrivals: readonly Arrival[], { size, bound, lateness }: Rules) {
  let largest: number | null = null;
  let watermark: number | null = null;
  const windows: Record<number, Slot> = {};
  const dropped: string[] = [];
  for (const { id, at } of arrivals) {
    const start = Math.floor(at / size) * size;
    if (watermark !== null && watermark >= start + size + lateness) dropped.push(id);
    else (windows[start] ??= { count: 0, result: null, deleted: false }).count++;
    largest = Math.max(largest ?? at, at);
    watermark = largest - bound;
    for (const [from, slot] of Object.entries(windows)) {
      const end = Number(from) + size;
      if (watermark >= end) slot.result = slot.count;
      slot.deleted = watermark >= end + lateness;
    }
  }
  return { largest, watermark, windows, dropped };
}

export const clock = (minute: number, hour = 8) => {
  const total = hour * 60 + minute;
  return [Math.floor(total / 60), total % 60].map((part) => String(part).padStart(2, "0")).join(":");
};

/** The page's estimate: 5 minute windows, 2 minute bound, 5 minutes lateness, 200 events/s, 1,000 stations, 200 bytes. */
export function sizing() {
  const [size, bound, lateness, perSecond, stations, bytes] = [5, 2, 5, 200, 1000, 200];
  const held = size + bound + lateness;
  const rows = perSecond * held * 60;
  return { held, counts: stations * Math.ceil(held / size), rows, megabytes: (rows * bytes) / 1_000_000 };
}
