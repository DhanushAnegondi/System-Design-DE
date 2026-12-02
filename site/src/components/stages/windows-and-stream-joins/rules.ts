// The arithmetic of content/claims/c6.md: nothing is run. Times are minutes after midnight, UTC.
export const at = (h: number, m: number) => h * 60 + m;
export const clock = (t: number) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;

/** Starts of the windows holding `t`: the start is in, the end is out, starts sit on multiples of `slide`. */
export function windowStarts(t: number, size: number, slide: number) {
  const starts: number[] = [];
  for (let s = Math.floor(t / slide) * slide; s > t - size; s -= slide) starts.unshift(s);
  return starts;
}

/** The windows a window join would find both times in. */
export const sharedStarts = (a: number, b: number, size: number, slide: number) =>
  windowStarts(a, size, slide).filter((s) => windowStarts(b, size, slide).includes(s));

/** [window start, how many times fall in it], for every window that holds at least one. */
export function counts(times: readonly number[], size: number, slide: number) {
  const seen = new Map<number, number>();
  for (const s of times.flatMap((t) => windowStarts(t, size, slide))) seen.set(s, (seen.get(s) ?? 0) + 1);
  return [...seen].sort((a, b) => a[0] - b[0]);
}

/** [window end, count] for cumulating windows that share one start. */
export const cumulative = (times: readonly number[], start: number, step: number, max: number) =>
  Array.from({ length: max / step }, (_, i) => start + (i + 1) * step).map((end) => [end, times.filter((t) => t >= start && t < end).length]);

/** Rows held at a steady rate when each row waits `seconds`. */
export const held = (rate: number, seconds: number) => rate * seconds;

export const RIDES = [
  { id: "r1", ended: at(8, 4), paid: at(8, 7) },
  { id: "r2", ended: at(8, 9), paid: at(8, 11) },
  { id: "r3", ended: at(8, 12), paid: at(8, 25) },
  { id: "r4", ended: at(8, 15), paid: null },
] as const;

export type Ride = (typeof RIDES)[number];
export type Mode = "window" | "interval" | "regular";

export function matches(mode: Mode, { ended, paid }: Ride) {
  if (paid === null) return false;
  if (mode === "window") return sharedStarts(ended, paid, 10, 10).length > 0;
  if (mode === "interval") return paid >= ended && paid <= ended + 10;
  return true;
}

export const matched = (mode: Mode) => RIDES.filter((r) => matches(mode, r)).length;
