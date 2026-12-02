import { clear, pathD, sample } from './geom';
import { add, dist, len, normal, unit, type Box, type Pt, type Seg, type Side } from './geom';
import { rounded } from './astar';
import { busyGridPath } from './grid';

/* Lines of the schema explorer v2: from a foreign-key row to the key row of the dimension (row-level ports, 7.4), routed
   with the shared router pieces (../route: clearance test, A* grid, rounded corners).
   A busy table (the hub fact) also gets ports on its top and bottom: a dimension straight above or below is reached from
   the side that faces it, spread along that side and sorted by the far end, so lines do not cross at the box.
   Left and right ports sit on the row's centre line; several lines into one key row fan out up to 6 px apart.
   Budget (sprint 4, Stripe hang): every view gets BUDGET_UNITS of work (BUDGET_MS at most) and each line BUDGET_EXPAND
   grid states; a line that runs out becomes a proxy chip (drawn false), never a straight line through boxes. */

export interface RLink { id: string; source: string; sRow: number; target: string; tRow: number }
/** `drawn` false = a proxy: the line is not drawn, the fact shows a chip on its key row instead (segs empty). */
export interface RRoute { id: string; source: string; target: string; a: Pt; b: Pt; sa: Side; sb: Side; segs: Seg[]; d: string; ok: boolean; drawn: boolean }
export interface ROpts {
  fast?: boolean; margin?: number;
  /** The hub of the star and its dims: a line from any other table enters a ring dim from a side that does not face
      the hub, so the space between the hub and its dims carries the hub's own lines only. */
  hub?: string; ring?: Set<string>;
  /** Small boxes the lines keep 3 px off (the "N keys" pills), except the line that owns each. */
  avoid?: { box: Box; owner: string }[];
  /** Proxy rule (fix 2): with a hub, a line that does not touch the hub is drawn only when its route is at most this
      long (px) and crosses no line already drawn; otherwise it becomes a proxy chip. The hub's lines are always drawn. */
  proxy?: number;
  /** Links drawn like the hub's whatever their length (a dim to its outrigger: the snowflake arm). */
  keep?: Set<string>;
  /** Hard budget (defaults BUDGET_UNITS / BUDGET_MS / BUDGET_EXPAND). Past `units` of work or `ms` of routing a line
      gets one cheap try on its chosen sides; a line past `expand` grid states stops searching; either way, no route = a proxy chip. */
  budget?: { ms?: number; units?: number; expand?: number };
}

/** Per view: work in point-box tests (deterministic) and wall-clock time (a safety net for slow devices). Per line: A*
    states expanded over all its grid searches. Measured on the laid-out cases (tests/site/schema.spec.ts, "routing
    budget"): settled views at most 36.5 M units / 127 ms (doordash normalized; uber normalized 49 M in a frame while
    boxes move) and 2,684 states per line, so the caps never bite on them and they route exactly as before. A 50 ms
    wall-clock cap would have: spotify, netflix, uber and doordash views take 52-127 ms. The Stripe hang was minutes. */
export const BUDGET_UNITS = 100e6, BUDGET_MS = 400, BUDGET_EXPAND = 60_000;
/** What the last routeSchema call spent: time, grid work, the most states one line expanded, lines that ran out. */
export interface RStats { ms: number; units: number; expanded: number; cells: number; maxLine: number; late: boolean; gaveUp: string[] }
export const routeStats: RStats = { ms: 0, units: 0, expanded: 0, cells: 0, maxLine: 0, late: false, gaveUp: [] };
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Proper crossings of polyline p with polyline q, leaving out points within `skip` px of either line's ends. */
function crossCount(p: Pt[], q: Pt[], skip = 16): number {
  const ends = [p[0], p[p.length - 1], q[0], q[q.length - 1]];
  const bb = (r: Pt[]) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const z of r) { x0 = Math.min(x0, z.x); y0 = Math.min(y0, z.y); x1 = Math.max(x1, z.x); y1 = Math.max(y1, z.y); } return { x0, y0, x1, y1 }; };
  const A = bb(p), B = bb(q);
  if (A.x1 < B.x0 || B.x1 < A.x0 || A.y1 < B.y0 || B.y1 < A.y0) return 0;
  let n = 0;
  const hits: Pt[] = [];
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i];
    if (Math.max(a.x, b.x) < B.x0 || Math.min(a.x, b.x) > B.x1 || Math.max(a.y, b.y) < B.y0 || Math.min(a.y, b.y) > B.y1) continue;
    for (let j = 1; j < q.length; j++) {
      const c = q[j - 1], d = q[j];
      const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
      if (Math.abs(den) < 1e-9) continue;
      const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den, u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const x = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
      if (ends.some((e) => Math.hypot(e.x - x.x, e.y - x.y) < skip) || hits.some((h) => Math.hypot(h.x - x.x, h.y - x.y) < 6)) continue;
      hits.push(x); n++;
    }
  }
  return n;
}

const SIDES: Side[] = ['l', 'r', 't', 'b'];

function cubic(a: Pt, sa: Side, b: Pt, sb: Side): Seg[] {
  const d = dist(a, b), na = normal(sa), nb = normal(sb);
  let k = Math.max(28, Math.min(160, d * 0.45));
  if (sa === sb || (na.x * (b.x - a.x) + na.y * (b.y - a.y)) < 0) k = Math.max(k, 64);
  return [[a, add(a, na, k), add(b, nb, k), b]];
}

function via(a: Pt, sa: Side, w: Pt, b: Pt, sb: Side): Seg[] {
  const ka = Math.max(24, Math.min(90, dist(a, w) * 0.45)), kb = Math.max(24, Math.min(90, dist(w, b) * 0.45));
  const c1 = add(a, normal(sa), ka), c4 = add(b, normal(sb), kb), t = unit(c1, c4);
  const kw = Math.min(dist(a, w), dist(w, b)) * 0.4;
  return [[a, c1, add(w, t, -kw), w], [w, add(w, t, kw), c4, b]];
}

/** Does side s of box A face point p (p lies beyond that side)? */
const faces = (A: Box, s: Side, p: Pt) => (s === 'l' ? p.x < A.x : s === 'r' ? p.x > A.x + A.w : s === 't' ? p.y < A.y : p.y > A.y + A.h);

export function routeSchema(boxes: Box[], links: RLink[], rowY: (box: string, row: number) => number, o: ROpts = {}): RRoute[] {
  const m = o.margin ?? 8;
  const t0 = now(), msCap = o.budget?.ms ?? BUDGET_MS, unitCap = o.budget?.units ?? BUDGET_UNITS, expandCap = o.budget?.expand ?? BUDGET_EXPAND;
  /** Work done so far, in point-box tests (deterministic, so the same view always routes the same way). */
  let units = 0, lateSeen = false;
  const late = () => lateSeen || (lateSeen = units > unitCap || now() - t0 > msCap);
  const work = { expanded: 0, cells: 0, over: false };
  const gaveUp: string[] = [];
  /** States the current line may still expand; `blown` once it ran out of states or the view out of time. */
  let lineLeft = expandCap, blown = false, maxLine = 0;
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const hubBox = o.hub ? byId.get(o.hub) : undefined;
  const live = links.filter((l) => byId.has(l.source) && byId.has(l.target) && l.source !== l.target);
  // the ring gap round the hub belongs to the hub's own lines: every other line keeps out of it
  const inner: Box | null = hubBox ? { id: '~inner', x: hubBox.x - 48, y: hubBox.y - 48, w: hubBox.w + 96, h: hubBox.h + 96 } : null;
  const ok = (segs: Seg[], ends: string[]) => {
    const pts = sample(segs, 5);
    units += pts.length * boxes.length;
    return clear(pts, boxes, ends, m) && (!inner || ends.includes(hubBox!.id) || clear(pts, [inner], [], 0))
      && (!o.avoid?.length || clear(pts, o.avoid.filter((v) => v.owner !== cur).map((v) => v.box), [], 3));
  };
  let cur = '';
  const center = (b: Box): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  /** Rough port for choosing sides: the row on l / r, the point of the side nearest the far box on t / b. */
  const rough = (B: Box, s: Side, row: number, far: Pt): Pt => {
    if (s === 'l' || s === 'r') return { x: s === 'l' ? B.x : B.x + B.w, y: B.y + rowY(B.id, row) };
    return { x: Math.max(B.x + 16, Math.min(B.x + B.w - 16, far.x)), y: s === 't' ? B.y : B.y + B.h };
  };

  // 1. sides: the shortest clear cubic, rows (left / right) preferred, sides that face away penalised
  const sides = live.map((l): [Side, Side] => {
    cur = l.id;
    const A = byId.get(l.source)!, B = byId.get(l.target)!, ca = center(A), cb = center(B);
    const xSep = B.x > A.x + A.w || B.x + B.w < A.x;
    let best: [Side, Side] = [cb.x < ca.x ? 'l' : 'r', cb.x < ca.x ? 'r' : 'l'], bc = Infinity;
    if (late()) return best; // out of budget: the facing row ports, untested
    for (const sa of SIDES) for (const sb of SIDES) {
      const a = rough(A, sa, l.sRow, cb), b = rough(B, sb, l.tRow, ca);
      const segs = cubic(a, sa, b, sb);
      let c = len(sample(segs, 10)) + (ok(segs, [A.id, B.id]) ? 0 : 1e5);
      if (!faces(A, sa, b)) c += 400;
      if (!faces(B, sb, a)) c += 400;
      if ((sa === 't' || sa === 'b') && xSep) c += 120; // a row port reads better while the dim is beside the box
      if ((sb === 't' || sb === 'b') && xSep) c += 120;
      if (hubBox && l.source !== hubBox.id && o.ring?.has(B.id) && faces(B, sb, center(hubBox))) c += 600;
      if (hubBox && l.target !== hubBox.id && o.ring?.has(A.id) && l.source !== hubBox.id && faces(A, sa, center(hubBox))) c += 600;
      if (c < bc) { bc = c; best = [sa, sb]; }
    }
    return best;
  });

  // 2. ports: rows on left / right (fanned when several lines share a row), spread along top / bottom
  const port: Pt[][] = live.map(() => [{ x: 0, y: 0 }, { x: 0, y: 0 }]);
  type End = { i: number; end: 0 | 1; box: Box; side: Side; row: number; key: number };
  const groups = new Map<string, End[]>();
  live.forEach((l, i) => ([0, 1] as const).forEach((e) => {
    const box = byId.get(e ? l.target : l.source)!, side = sides[i][e], row = e ? l.tRow : l.sRow;
    const far = center(byId.get(e ? l.source : l.target)!);
    const k = side === 't' || side === 'b' ? `${box.id} ${side}` : `${box.id} ${side} ${row}`;
    groups.set(k, [...(groups.get(k) ?? []), { i, end: e, box, side, row, key: side === 't' || side === 'b' ? far.x : far.y }]);
  }));
  for (const list of groups.values()) {
    const { box: B, side } = list[0];
    // equal far ends (four date keys to one dim) keep row order on both ends, so their lines run side by side
    list.sort((p, q) => p.key - q.key || live[p.i].sRow - live[q.i].sRow);
    if (side === 't' || side === 'b') {
      list.forEach((e, k) => { port[e.i][e.end] = { x: B.x + (B.w * (k + 1)) / (list.length + 1), y: side === 't' ? B.y : B.y + B.h }; });
    } else {
      const step = list.length > 1 ? Math.min(6, 14 / (list.length - 1)) : 0;
      list.forEach((e, k) => { port[e.i][e.end] = { x: side === 'l' ? B.x : B.x + B.w, y: B.y + rowY(B.id, e.row) + (k - (list.length - 1) / 2) * step }; });
    }
  }

  // 3. geometry: cubic, else one waypoint round the box in the way; failing that the same on the other side pairs
  //    (shortest first), then A* on the grid from the chosen sides, then from the others. Lines are routed one after
  //    another; a candidate that would run within 5 px of an earlier line for more than 48 px is refused (no long
  //    parallel runs), and the grid search pays extra for cells next to earlier lines.
  const HASH = 8;
  const seen = new Map<number, Pt[]>();
  const key = (x: number, y: number) => Math.floor(x / HASH) * 100003 + Math.floor(y / HASH);
  const near = (p: Pt, r: number) => {
    const gx = Math.floor(p.x / HASH), gy = Math.floor(p.y / HASH), k = Math.ceil(r / HASH);
    for (let dx = -k; dx <= k; dx++) for (let dy = -k; dy <= k; dy++) {
      const list = seen.get((gx + dx) * 100003 + gy + dy);
      if (list && list.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < r)) return true;
    }
    return false;
  };
  const remember = (segs: Seg[]) => { for (const q of sample(segs, 4)) { const k = key(q.x, q.y); seen.set(k, [...(seen.get(k) ?? []), q]); } };
  /** Longest stretch (px) the path runs within 5 px of an earlier line, its first and last 24 px left out. */
  const crowd = (segs: Seg[]) => {
    const pts = sample(segs, 4), a = pts[0], b = pts[pts.length - 1];
    let run = 0, worst = 0;
    for (const q of pts) {
      if (Math.hypot(q.x - a.x, q.y - a.y) < 24 || Math.hypot(q.x - b.x, q.y - b.y) < 24) { run = 0; continue; }
      run = near(q, 5) ? run + 4 : 0;
      worst = Math.max(worst, run);
    }
    return worst;
  };
  const LIMIT = 48;
  let guard: ((segs: Seg[]) => boolean) | null = null;
  const drawnPts: Pt[][] = [];
  const attempt = (a: Pt, sa: Side, b: Pt, sb: Side, ends: string[], strict: boolean): Seg[] | null => {
    const fine = (segs: Seg[]) => ok(segs, ends) && (!strict || crowd(segs) <= LIMIT) && (!guard || guard(segs));
    const c = cubic(a, sa, b, sb);
    if (fine(c)) return c;
    const pa = add(a, normal(sa), 30), pb = add(b, normal(sb), 30), md = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 }, u = unit(pa, pb), n = { x: -u.y, y: u.x };
    const ws: Pt[] = [];
    for (let s2 = 48; s2 < 320; s2 += 48) ws.push(add(md, n, s2), add(md, n, -s2));
    const pts = sample(c, 8);
    for (const q of boxes) if (!ends.includes(q.id) && pts.some((p) => p.x > q.x - m && p.x < q.x + q.w + m && p.y > q.y - m && p.y < q.y + q.h + m))
      for (const [fx, fy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) ws.push({ x: q.x + fx * q.w + (fx ? 32 : -32), y: q.y + fy * q.h + (fy ? 32 : -32) });
    let best: Seg[] | null = null, bl = Infinity;
    for (const w of ws) {
      if (late()) break;
      const s2 = via(a, sa, w, b, sb), L = len(sample(s2, 10));
      if (L < bl && fine(s2)) { best = s2; bl = L; }
    }
    return best;
  };
  const grid = (a: Pt, sa: Side, b: Pt, sb: Side, ends: string[], strict: boolean): Seg[] | null => {
    if (lineLeft <= 0 || late()) { blown = true; return null; }
    const extra = (o.avoid ?? []).filter((v) => v.owner !== cur).map((v) => v.box);
    const before = work.expanded, cells0 = work.cells;
    // a line that must be drawn (the main fact's, a module's just turned on) tries each pair of sides on a share of its budget, so a
    // pair that cannot be reached (a port boxed in by other lines) does not eat the whole line's budget before the next pair is tried
    const room = lineLeft, cap = o.keep?.has(cur) ? Math.min(room, Math.ceil(expandCap / 6)) : room;
    const g = busyGridPath([...boxes, ...extra, ...(inner && !ends.includes(hubBox!.id) ? [inner] : [])], add(a, normal(sa), 24), add(b, normal(sb), 24), { cell: 16, inflate: 14, bend: 4, busy: (q) => near(q, 9), busyCost: 6, maxExpand: cap, work });
    lineLeft -= work.expanded - before;
    units += (work.expanded - before) * 4 + (work.cells - cells0);
    if (work.over) { work.over = false; if (cap >= room || lineLeft <= 0) blown = true; }
    if (!g) return null;
    const s2 = rounded([a, ...g, b], 12);
    return ok(s2, ends) && (!strict || crowd(s2) <= LIMIT) ? s2 : null;
  };
  // the hub's lines first, then the rest; short lines first in each, as they have the fewest ways round
  const touchesHub = (l: RLink) => (!!hubBox && (l.source === hubBox.id || l.target === hubBox.id)) || !!o.keep?.has(l.id);
  const proxyOn = o.proxy != null && !!hubBox;
  const order = live.map((_, i) => i).sort((p, q) => (proxyOn ? Number(!touchesHub(live[p])) - Number(!touchesHub(live[q])) : 0) || dist(port[p][0], port[p][1]) - dist(port[q][0], port[q][1]));
  const result: RRoute[] = new Array(live.length);
  for (const i of order) {
    const l = live[i];
    cur = l.id;
    const A = byId.get(l.source)!, B = byId.get(l.target)!, ends = [A.id, B.id];
    const out = (a: Pt, sa: Side, b: Pt, sb: Side, segs: Seg[], good: boolean): RRoute => ({ id: l.id, source: l.source, target: l.target, a, b, sa, sb, segs, d: pathD(segs), ok: good, drawn: true });
    const [sa, sb] = sides[i], a = port[i][0], b = port[i][1];
    const others: [Side, Side, Pt, Pt][] = [];
    for (const s1 of SIDES) for (const s2 of SIDES) if (s1 !== sa || s2 !== sb) others.push([s1, s2, rough(A, s1, l.sRow, center(B)), rough(B, s2, l.tRow, center(A))]);
    others.sort((p, q) => dist(p[2], p[3]) - dist(q[2], q[3]));
    let r: RRoute | null = null;
    if (proxyOn && !touchesHub(l)) {
      // a proxy unless a short, clear route exists that crosses no line drawn so far (no grid search: a line that
      // needs one is not short); once the view's time is spent, a proxy without trying
      const max = o.proxy!;
      guard = (segs) => { const pts = sample(segs, 6); units += pts.length + drawnPts.length * 16; return len(pts) <= max && drawnPts.every((q) => crossCount(pts, q) === 0); };
      if (dist(a, b) <= max && !late()) {
        const first = attempt(a, sa, b, sb, ends, true);
        if (first) r = out(a, sa, b, sb, first, true);
        else for (const [s1, s2, p, q] of others.slice(0, 6)) { const x = attempt(p, s1, q, s2, ends, true); if (x) { r = out(p, s1, q, s2, x, true); break; } }
      }
      guard = null;
      if (!r) { result[i] = { id: l.id, source: l.source, target: l.target, a, b, sa, sb, segs: [], d: '', ok: true, drawn: false }; continue; }
      remember(r.segs);
      drawnPts.push(sample(r.segs, 6));
      result[i] = r;
      continue;
    }
    lineLeft = expandCap; blown = false;
    const used0 = work.expanded;
    if (late()) {
      // the view's budget is spent: the plain curve on the chosen sides if it is clear, else a chip
      const c = cubic(a, sa, b, sb);
      if (ok(c, ends)) r = out(a, sa, b, sb, c, true); else blown = true;
    } else for (const strict of [true, false]) {
      const first = attempt(a, sa, b, sb, ends, strict);
      if (first) { r = out(a, sa, b, sb, first, true); break; }
      for (const [s1, s2, p, q] of others) {
        if (late()) { blown = true; break; }
        const x = attempt(p, s1, q, s2, ends, strict); if (x) { r = out(p, s1, q, s2, x, true); break; }
      }
      if (r || blown) break;
      if (!o.fast) {
        const g = grid(a, sa, b, sb, ends, strict);
        if (g) { r = out(a, sa, b, sb, g, true); break; }
        for (const [s1, s2, p, q] of strict ? others.slice(0, 3) : others) { const x = grid(p, s1, q, s2, ends, strict); if (x) { r = out(p, s1, q, s2, x, true); break; } }
        if (r || blown) break;
      }
    }
    maxLine = Math.max(maxLine, work.expanded - used0);
    if (!r && blown) {
      // out of budget: a proxy chip on the key row, not a straight line through boxes
      gaveUp.push(l.id);
      result[i] = { id: l.id, source: l.source, target: l.target, a, b, sa, sb, segs: [], d: '', ok: true, drawn: false };
      continue;
    }
    r ??= out(a, sa, b, sb, cubic(a, sa, b, sb), false);
    remember(r.segs);
    drawnPts.push(sample(r.segs, 6));
    result[i] = r;
  }
  Object.assign(routeStats, { ms: now() - t0, units, expanded: work.expanded, cells: work.cells, maxLine, late: lateSeen, gaveUp });
  return result;
}

/** End marks: crow's foot (many) at the foreign key, a bar (one) at the key it points at. */
export function marks(r: RRoute): string {
  const f = (p: Pt, s: Side) => { const n = normal(s), t = { x: -n.y, y: n.x }; return (k: number, w: number) => add(add(p, n, k), t, w); };
  const P = (q: Pt) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
  const A = f(r.a, r.sa), B = f(r.b, r.sb);
  return `M ${P(A(11, 0))} L ${P(A(0, -5))} M ${P(A(11, 0))} L ${P(A(0, 0))} M ${P(A(11, 0))} L ${P(A(0, 5))} M ${P(B(7, -5))} L ${P(B(7, 5))}`;
}

/** Point comparisons one pillSpot call may make (sprint 4): a pill on a very long line among many (a broken layout)
    looked at every point of every line for every candidate spot, minutes of work. The laid-out cases use at most 2,809
    (the first spot tried is free; pillStats.maxWork, node probe on all seven layouts). Past it, the best spot found so
    far, or no pill. */
export const PILL_WORK = 100e3;
export const pillStats = { maxWork: 0 };

/** Where the "N keys" pill of a drawn line goes (fix 2): centred on its own line at the straightest point nearest the
    middle, at least `gap` px from every other line and from the hub, clear of boxes and of pills placed before it.
    Falls back to the candidate with the most room when no point meets the gap. */
export function pillSpot(r: RRoute, others: Pt[][], boxes: Box[], hub: Box | undefined, w: number, h: number, gap = 25): Box | null {
  if (!r.segs.length) return null;
  const pts = sample(r.segs, 2);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  const L = cum[cum.length - 1];
  const at = (s: number) => { let k = 0; while (k < cum.length - 1 && cum[k] < s) k++; return k; };
  const boxGap = (b: Box, c: Pt) => Math.max(b.x - c.x, c.x - b.x - b.w, b.y - c.y, c.y - b.y - b.h);
  const idx = pts.map((_, k) => k).sort((p, q) => Math.abs(cum[p] - L / 2) - Math.abs(cum[q] - L / 2));
  let best: { box: Box; room: number } | null = null;
  const per = others.reduce((s, q) => s + q.length, 0) + boxes.length;
  let work = 0;
  for (const k of idx) {
    if ((work += cum.length) > PILL_WORK) break;
    const c = pts[k], t = unit(pts[Math.max(0, k - 2)], pts[Math.min(pts.length - 1, k + 2)]);
    const half = (Math.abs(t.x) * w + Math.abs(t.y) * h) / 2;
    if (cum[k] < half + 8 || cum[k] > L - half - 8) continue;
    // straight: the line stays within 1.5 px of its chord across the pill
    const lo = pts[at(cum[k] - half)], hi = pts[at(cum[k] + half)], u = unit(lo, hi);
    let bend = 0;
    for (let j = at(cum[k] - half); j <= at(cum[k] + half); j++) bend = Math.max(bend, Math.abs((pts[j].x - lo.x) * u.y - (pts[j].y - lo.y) * u.x));
    if (bend > 1.5) continue;
    const box: Box = { id: `pill:${r.id}`, x: c.x - w / 2, y: c.y - h / 2, w, h };
    if (boxes.some((b) => b.x < box.x + box.w + 4 && box.x < b.x + b.w + 4 && b.y < box.y + box.h + 4 && box.y < b.y + b.h + 4)) continue;
    let room = hub ? boxGap(hub, c) : Infinity;
    work += per;
    for (const q of others) for (const p of q) {
      room = Math.min(room, Math.hypot(p.x - c.x, p.y - c.y));
      if (p.x > box.x - 3 && p.x < box.x + box.w + 3 && p.y > box.y - 3 && p.y < box.y + box.h + 3) room = -1;
    }
    if (room >= gap) { pillStats.maxWork = Math.max(pillStats.maxWork, work); return box; }
    if (room > 0 && (!best || room > best.room)) best = { box, room };
  }
  pillStats.maxWork = Math.max(pillStats.maxWork, Math.min(work, PILL_WORK));
  return best?.box ?? null;
}
