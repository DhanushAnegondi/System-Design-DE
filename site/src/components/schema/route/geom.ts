/* Geometry shared by the router, the A* fallback, label placement and the push rule. Every path is a list of cubic segments. */

export type Side = 't' | 'r' | 'b' | 'l';
export interface Pt { x: number; y: number }
export interface Box { id: string; x: number; y: number; w: number; h: number }
/** One cubic Bezier segment: start, control 1, control 2, end. Lines and rounded corners are stored as cubics too. */
export type Seg = [Pt, Pt, Pt, Pt];

export const SIDES = [...'trbl'] as Side[];
const NORMALS: Record<Side, Pt> = { t: { x: 0, y: -1 }, r: { x: 1, y: 0 }, b: { x: 0, y: 1 }, l: { x: -1, y: 0 } };
export const normal = (s: Side): Pt => NORMALS[s];
export const add = (a: Pt, b: Pt, k = 1): Pt => ({ x: a.x + b.x * k, y: a.y + b.y * k });
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const unit = (a: Pt, b: Pt): Pt => { const l = dist(a, b) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; };
export const sideLen = (b: Box, s: Side) => (s === 't' || s === 'b' ? b.w : b.h);

/** Point on side `s` of `b` at fraction f (0..1, left to right or top to bottom). */
export const portAt = (b: Box, s: Side, f: number): Pt =>
  ({ x: b.x + b.w * (s === 'r' ? 1 : s === 'l' ? 0 : f), y: b.y + b.h * (s === 'b' ? 1 : s === 't' ? 0 : f) });

const lerp = (a: Pt, b: Pt, k: number): Pt => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
export const line = (a: Pt, b: Pt): Seg => [a, lerp(a, b, 1 / 3), lerp(a, b, 2 / 3), b];
/** Quadratic corner (a, control c, b) as a cubic. */
export const quad = (a: Pt, c: Pt, b: Pt): Seg => [a, lerp(a, c, 2 / 3), lerp(b, c, 2 / 3), b];

export function bez([a, b, c, d]: Seg, t: number): Pt {
  const u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
  return { x: k0 * a.x + k1 * b.x + k2 * c.x + k3 * d.x, y: k0 * a.y + k1 * b.y + k2 * c.y + k3 * d.y };
}

/** Points along the path, about `step` px apart (control polygon length as the estimate). */
export function sample(segs: Seg[], step = 6): Pt[] {
  const out: Pt[] = [segs[0][0]];
  for (const s of segs) {
    const n = Math.max(2, Math.ceil((dist(s[0], s[1]) + dist(s[1], s[2]) + dist(s[2], s[3])) / step));
    for (let i = 1; i <= n; i++) out.push(bez(s, i / n));
  }
  return out;
}

export const pathD = (segs: Seg[]) => {
  const f = (p: Pt) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  return `M ${f(segs[0][0])}` + segs.map((s) => ` C ${f(s[1])} ${f(s[2])} ${f(s[3])}`).join('');
};

export const inBox = (p: Pt, b: Box, m: number) => p.x > b.x - m && p.x < b.x + b.w + m && p.y > b.y - m && p.y < b.y + b.h + m;
export const overlaps = (a: Box, b: Box, m = 0) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;

/**
 * True when the sampled path keeps `m` px off every box except its ends, and does not run back through its own end boxes
 * (the first and last two samples may touch them: that is where the line leaves and enters).
 */
export function clear(pts: Pt[], boxes: Box[], ends: string[], m: number): boolean {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  for (const b of boxes) {
    if (b.x - m > x1 || b.y - m > y1 || b.x + b.w + m < x0 || b.y + b.h + m < y0) continue;
    const own = ends.includes(b.id);
    for (let i = own ? 2 : 0; i < (own ? pts.length - 2 : pts.length); i++) if (inBox(pts[i], b, own ? -0.5 : m)) return false;
  }
  return true;
}

export const len = (pts: Pt[]) => pts.reduce((s, p, i) => (i ? s + dist(pts[i - 1], p) : 0), 0);
