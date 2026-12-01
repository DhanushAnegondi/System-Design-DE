// Thread connector geometry and timing (docs/plan/12-visual-kit.md section 2). Pure: no DOM, no clock.
import { cubicBezier, duration, ease } from "@/lib/motion";

export type Point = { x: number; y: number };
/** "x" runs left to right; "y" runs top to bottom (phone). */
export type Axis = "x" | "y";

/** ms. A re-plug settles at `replug + lag`; `pitch` is the gap between records that start together. */
export const TIMING = { replug: duration.travel, lag: 120, travel: duration.travel, pitch: 320 };

const bend = cubicBezier(...ease.hl);
// Not ease.hl: that covers most of the path in the first third and the pill's id cannot be read.
const glide = cubicBezier(0.45, 0.05, 0.35, 1);

/** How far to push a curve's control points sideways so ports that line up do not draw a ruled line. */
export const bow = (from: number, to: number) => Math.max(0, 12 - Math.abs(to - from));

/**
 * One cubic. Ports that line up are joined by one slight arc (both control points pushed the same way); offset ports
 * get one S, flat at both. `ctrl` is the second control point's cross coordinate; at rest it is the port's.
 */
export function threadCurve(from: Point, to: Point, ctrl: number, axis: Axis): Curve {
  const x = axis === "x";
  const k = (x ? to.x - from.x : to.y - from.y) / 2;
  // 2 to 8 px, less on a short stub (or it reads as an arrowhead), gone once the ports are 12 px apart.
  const b = Math.round(Math.min(x ? bow(from.y, to.y) : bow(from.x, to.x), 8, Math.max(2, Math.abs(k) / 6)));
  return x
    ? [[from.x, from.y], [from.x + k, from.y + b], [to.x - k, ctrl + b], [to.x, to.y]]
    : [[from.x, from.y], [from.x + b, from.y + k], [ctrl + b, to.y - k], [to.x, to.y]];
}

export const threadPath = (...args: Parameters<typeof threadCurve>) => curvePath(threadCurve(...args));

/** The one arrowhead: small, solid, no outline. Its tip overlaps the port by 1 px so the wire does not poke past it. */
export const HEAD = "M-8 -4L1 0L-8 4Z";

/** Where `HEAD` goes for a one-cubic path: at its end, turned along the real end tangent. */
export function headAt(d: string) {
  const [cx, cy, x, y] = d.match(/-?[\d.]+/g)!.slice(-4).map(Number);
  return `translate(${x} ${y}) rotate(${Math.round((Math.atan2(y - cy, x - cx) * 1800) / Math.PI) / 10})`;
}

type Xy = [x: number, y: number];
export type Curve = [Xy, Xy, Xy, Xy];

/** One cubic round a corner: it leaves `from` toward the corner and arrives at `to` from it. */
export function cornerCurve(from: Xy, corner: Xy, to: Xy): Curve {
  const toward = (p: Xy): Xy => [p[0] + 0.75 * (corner[0] - p[0]), p[1] + 0.75 * (corner[1] - p[1])];
  return [from, toward(from), toward(to), to];
}

export const curvePath = ([a, b, c, d]: Curve) => `M${a.join(" ")}C${b.join(" ")} ${c.join(" ")} ${d.join(" ")}`;

/** Cross coordinate of port `index` of `count` on a box centred on `centre`. */
export const portAt = (centre: number, index: number, count: number, gap = 22) => centre + (index - (count - 1) / 2) * gap;

/** A thread `t` ms into a re-plug from `start` to the port at `to`; the control point leaves 120 ms later. */
export function replug(start: { end: number; ctrl: number }, to: number, t: number) {
  const move = (a: number, at: number) => a + (to - a) * bend(at / TIMING.replug);
  return { end: move(start.end, t), ctrl: move(start.ctrl, t - TIMING.lag), done: t >= TIMING.replug + TIMING.lag };
}

/** Fraction of the thread an item has covered at `clock`, or null while it is not on it. */
export function itemProgress(clock: number, start: number) {
  const k = (clock - start) / TIMING.travel;
  return k < 0 || k >= 1 ? null : glide(k);
}
