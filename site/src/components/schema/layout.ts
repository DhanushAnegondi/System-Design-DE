// Placement of the explorer, ported from the atlas's build-time script (scripts/schema_layout.mjs, stage 1): a
// deterministic star round the main fact, other facts outside it. Module tables are placed last, in free space.
import { rowY, type SBox, type SLinkDef } from "./boxes";
import type { SchemaModel } from "./model";

type Rect = { x: number; y: number; w: number; h: number };
type Side = "t" | "r" | "b" | "l";
// RING is wider than the atlas's 56 px: a "2 keys" pill must fit on the line between the hub and a dimension beside it.
const SPACING = 64, RING = 96, SAT = 150, GUTTER = 80;
const SIDES: Side[] = ["t", "r", "b", "l"];

const bboxOf = (bs: Rect[]) => {
  const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y));
  const x1 = Math.max(...bs.map((b) => b.x + b.w)), y1 = Math.max(...bs.map((b) => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};
const hit = (a: Rect, b: Rect, m: number) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
const ctr = (b: Rect) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

function star(boxes: SBox[], links: SLinkDef[], mainFact: string): Map<string, Rect> {
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const hub = byId.get(mainFact) ?? boxes[0];
  const pos = new Map<string, Rect>([[hub.id, { x: 0, y: 0, w: hub.w, h: hub.h }]]);
  // module tables join no ring: turning one on must not reshuffle the core star
  const hubLinks = links.filter((l) => l.source === hub.id && !byId.get(l.target)!.module);

  // ring order: a chain on co-use (dims used by the same other facts end up next to each other)
  const users = (d: string) => new Set(links.filter((l) => l.target === d && l.source !== hub.id && !byId.get(l.source)!.module).map((l) => l.source));
  const co = (a: string, b: string) => [...users(a)].filter((u) => users(b).has(u)).length;
  const chain: string[] = [];
  const left = hubLinks.map((l) => l.target).sort((a, b) => users(b).size - users(a).size || a.localeCompare(b));
  while (left.length) {
    const last = chain[chain.length - 1];
    let k = 0;
    if (last) { let best = -1; left.forEach((d, i) => { const v = co(last, d); if (v > best) { best = v; k = i; } }); }
    chain.push(left.splice(k, 1)[0]);
  }

  // side counts: one per side while there are dims, then the columns up to what fits beside the hub, then rows
  const n = chain.length;
  const avgH = n ? chain.reduce((s, d) => s + byId.get(d)!.h, 0) / n : 150;
  const colCap = Math.max(1, Math.floor((hub.h + SPACING) / (avgH + SPACING)));
  const cnt: Record<Side, number> = { t: 0, r: 0, b: 0, l: 0 };
  for (let i = 0; i < Math.min(4, n); i++) cnt[SIDES[i]] += 1;
  let rest = n - Math.min(4, n);
  for (const s of ["l", "r", "l", "r", "l", "r"] as const) if (rest && cnt[s] < colCap) { cnt[s] += 1; rest -= 1; }
  for (let i = 0; rest; i++, rest--) cnt[i % 2 ? "b" : "t"] += 1;
  // clockwise: top left->right, right top->bottom, bottom right->left, left bottom->top
  const side: Record<Side, string[]> = { t: [], r: [], b: [], l: [] };
  let i = 0;
  for (const s of SIDES) for (let k = 0; k < cnt[s]; k++) side[s].push(chain[i++]);
  side.b.reverse(); side.l.reverse();
  const keyRow = (d: string) => hubLinks.find((l) => l.target === d)!.sRow;

  // columns: each dim's key row level with the hub row that points at it, then pushed apart; kept beside the hub
  for (const s of ["l", "r"] as const) {
    const list = side[s].sort((a, b) => keyRow(a) - keyRow(b)).map((d) => byId.get(d)!);
    let y = -Infinity;
    const ys = list.map((b) => { const v = Math.max(rowY(keyRow(b.id)) - rowY(0), y); y = v + b.h + SPACING; return v; });
    const top = ys[0] ?? 0, bottom = list.length ? ys[ys.length - 1] + list[list.length - 1].h : 0;
    const lo = -RING + 40, hi = hub.h + RING - 40;
    let shift = 0;
    if (bottom > hi) shift = hi - bottom;
    if (top + shift < lo) shift = lo - top;
    list.forEach((b, k) => pos.set(b.id, { x: s === "l" ? -RING - b.w : hub.w + RING, y: Math.round(ys[k] + shift), w: b.w, h: b.h }));
  }
  // rows above and below, centred on the hub
  for (const s of ["t", "b"] as const) {
    const list = side[s].map((d) => byId.get(d)!);
    let x = hub.w / 2 - (list.reduce((a, b) => a + b.w, 0) + SPACING * Math.max(0, list.length - 1)) / 2;
    for (const b of list) { pos.set(b.id, { x: Math.round(x), y: s === "t" ? -RING - b.h : hub.h + RING, w: b.w, h: b.h }); x += b.w + SPACING; }
  }
  const ring = bboxOf([...pos.values()]);

  /** Free spot for box b: outside the star (SAT px), `gap` px from every placed box, least `cost`. */
  const place = (b: SBox, cost: (q: Rect) => number, gap: number) => {
    const placed = [...pos.values()];
    const bb = bboxOf(placed);
    let best: Rect | undefined, bc = Infinity;
    for (let x = bb.x - b.w - 480; x <= bb.x + bb.w + 480; x += 16) for (let y = bb.y - b.h - 480; y <= bb.y + bb.h + 480; y += 16) {
      const q = { x, y, w: b.w, h: b.h };
      if (placed.some((p) => hit(q, p, gap - 0.5))) continue;
      // a free corner inside the star wins (not in the atlas): a small schema then shows every table at a readable zoom
      const corner = q.x >= ring.x && q.y >= ring.y && q.x + q.w <= ring.x + ring.w && q.y + q.h <= ring.y + ring.h;
      if (!corner && hit(q, ring, SAT - 0.5)) continue;
      const c = cost(q) - (corner ? 1e6 : 0);
      if (c < bc) { bc = c; best = q; }
    }
    pos.set(b.id, best!);
  };
  const linkedTo = (id: string) => links.filter((l) => l.source === id || l.target === id).map((l) => (l.source === id ? l.target : l.source));
  const lineCost = (id: string) => (q: Rect) => {
    const c = ctr(q);
    return linkedTo(id).filter((o) => pos.has(o)).reduce((s, o) => { const p = ctr(pos.get(o)!); return s + Math.hypot(p.x - c.x, p.y - c.y); }, 0);
  };
  // other facts and dims the hub does not use, each once something it links to is placed
  for (const modulePass of [false, true]) {
    // a module table goes where it shrinks the drawing least on a canvas about 1.4 times wider than tall
    const size = (rects: Rect[]) => { const b = bboxOf(rects); return Math.max(b.w / 1.4, b.h); };
    const grows = (q: Rect) => (modulePass ? 100 * size([...pos.values(), q]) : 0);
    let todo = boxes.filter((b) => !!b.module === modulePass && !pos.has(b.id));
    while (todo.length) {
      const next = todo.find((b) => linkedTo(b.id).some((o) => pos.has(o))) ?? todo[0];
      const near = lineCost(next.id);
      place(next, (q) => near(q) + grows(q), GUTTER);
      todo = todo.filter((b) => b !== next);
    }
  }
  return pos;
}

/** Columns left to right, each as wide as its widest box; an empty column takes no room. */
function columns(boxes: SBox[], slots: NonNullable<SchemaModel["slots"]>): Record<string, Rect> {
  const out: Record<string, Rect> = {};
  let x = 0;
  for (const col of [...new Set(boxes.map((b) => slots[b.id][0]))].sort((a, b) => a - b)) {
    const list = boxes.filter((b) => slots[b.id][0] === col), w = Math.max(...list.map((b) => b.w));
    for (const b of list) out[b.id] = { x: x + (w - b.w) / 2, y: slots[b.id][1], w: b.w, h: b.h };
    x += w + RING;
  }
  return out;
}

/** Top-left of every box. */
export function layoutSchema(boxes: SBox[], links: SLinkDef[], mainFact: string, slots?: SchemaModel["slots"]): Record<string, Rect> {
  if (slots && boxes.every((b) => slots[b.id])) return columns(boxes, slots);
  return Object.fromEntries(star(boxes, links, mainFact));
}
