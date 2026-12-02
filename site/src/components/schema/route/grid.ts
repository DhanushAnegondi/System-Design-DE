import type { Box, Pt } from './geom';

/* A* on a coarse free-space grid for the schema explorer: a grid search with one
   rule the schema needs: a cell next to a line routed earlier costs extra, so two lines that would share a corridor
   take neighbouring cells (16 px apart) instead of running on top of each other. A call may carry a cap on expanded
   states (`maxExpand`) and a shared work counter, so the caller can hold a whole view to a budget. */

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export interface BusyGridOpts {
  cell: number; inflate: number; bend: number; busy(p: Pt): boolean; busyCost: number;
  /** Budget (sprint 4): give up (null, `work.over` set) after this many expanded states. */
  maxExpand?: number;
  /** Work counter shared across calls: states expanded, cells set up; `over` once a call gave up on its budget. */
  work?: { expanded: number; cells: number; over: boolean };
}

export function busyGridPath(boxes: Box[], a: Pt, b: Pt, o: BusyGridOpts): Pt[] | null {
  const { cell, inflate } = o;
  let x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
  for (const q of boxes) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.w); y1 = Math.max(y1, q.y + q.h); }
  x0 = Math.floor((x0 - 96) / cell) * cell; y0 = Math.floor((y0 - 96) / cell) * cell;
  const W = Math.ceil((x1 + 96 - x0) / cell), H = Math.ceil((y1 + 96 - y0) / cell);
  if (o.work) o.work.cells += W * H;
  const blocked = new Uint8Array(W * H), extra = new Uint8Array(W * H);
  for (const q of boxes) {
    const i0 = Math.max(0, Math.floor((q.x - inflate - x0) / cell)), i1 = Math.min(W - 1, Math.ceil((q.x + q.w + inflate - x0) / cell));
    const j0 = Math.max(0, Math.floor((q.y - inflate - y0) / cell)), j1 = Math.min(H - 1, Math.ceil((q.y + q.h + inflate - y0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cx = x0 + (i + 0.5) * cell, cy = y0 + (j + 0.5) * cell;
      if (cx > q.x - inflate && cx < q.x + q.w + inflate && cy > q.y - inflate && cy < q.y + q.h + inflate) blocked[j * W + i] = 1;
    }
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (!blocked[j * W + i] && o.busy({ x: x0 + (i + 0.5) * cell, y: y0 + (j + 0.5) * cell })) extra[j * W + i] = 1;
  const cellOf = (p: Pt) => {
    const i = Math.floor((p.x - x0) / cell), j = Math.floor((p.y - y0) / cell);
    for (let r = 0; r < 3; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const ii = i + di, jj = j + dj;
      if (ii >= 0 && jj >= 0 && ii < W && jj < H && !blocked[jj * W + ii]) return jj * W + ii;
    }
    return -1;
  };
  const s = cellOf(a), g = cellOf(b);
  if (s < 0 || g < 0) return null;
  const gi = g % W, gj = (g / W) | 0;
  const N = W * H * 4, cost = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const open: number[][] = [];
  const push = (st: number, v: number) => { const c = st >> 2; (open[v + Math.abs((c % W) - gi) + Math.abs(((c / W) | 0) - gj)] ??= []).push(st); };
  for (let d = 0; d < 4; d++) { cost[s * 4 + d] = 0; push(s * 4 + d, 0); }
  let end = -1, n = 0;
  const cap = o.maxExpand ?? Infinity;
  for (let f = 0; f < open.length && end < 0; f++) {
    for (const q = open[f] ?? []; q.length;) {
      const st = q.pop()!, c = st >> 2, d = st & 3, ci = c % W, cj = (c / W) | 0;
      if (done[st]) continue;
      done[st] = 1;
      if (++n > cap) { if (o.work) { o.work.expanded += n - 1; o.work.over = true; } return null; }
      if (c === g) { end = st; break; }
      for (let nd = 0; nd < 4; nd++) {
        const ni = ci + DIRS[nd][0], nj = cj + DIRS[nd][1], nc = nj * W + ni, ns = nc * 4 + nd;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H || blocked[nc]) continue;
        const v = cost[st] + 1 + (nd === d ? 0 : o.bend) + (extra[nc] ? o.busyCost : 0);
        if (v < cost[ns]) { cost[ns] = v; from[ns] = st; push(ns, v); }
      }
    }
  }
  if (o.work) o.work.expanded += n;
  if (end < 0) return null;
  const cells: Pt[] = [];
  for (let st = end; st >= 0; st = from[st]) { const c = st >> 2; cells.unshift({ x: x0 + ((c % W) + 0.5) * cell, y: y0 + (((c / W) | 0) + 0.5) * cell }); }
  return align(cells, a, b);
}

function align(c: Pt[], a: Pt, b: Pt): Pt[] {
  const p = simplify(c);
  if (p.length === 1) return simplify([a, { x: a.x, y: b.y }, b]);
  const fix = (i: number, j: number, s: Pt) => { if (p[i].y === p[j].y) { p[i].y = s.y; p[j].y = s.y; } else { p[i].x = s.x; p[j].x = s.x; } };
  fix(0, 1, a);
  fix(p.length - 1, p.length - 2, b);
  return simplify([a, ...p, b]);
}

function simplify(p: Pt[]): Pt[] {
  const o: Pt[] = [];
  for (const q of p) {
    const n = o.length, v = o[n - 1], u = o[n - 2];
    if (v && Math.abs(v.x - q.x) + Math.abs(v.y - q.y) < 0.02) continue;
    if (u && Math.abs((v.x - u.x) * (q.y - v.y) - (v.y - u.y) * (q.x - v.x)) < 0.01) o[n - 1] = { ...q }; else o.push({ ...q });
  }
  return o;
}
