// Places a topic's nodes on a grid and routes its edges. The narrow drawing swaps columns and rows, so one
// data file serves the wide board, the phone and the preview card.
import { type Curve, cornerCurve, threadCurve } from "@/components/proto/thread/geometry";
import type { ArchEdge, ArchNode, ArchTier, TopicArch } from "@/content/arch/types";

export type Box = { x: number; y: number; w: number; h: number };
export type Point = [number, number];
export type EdgeLabelAt = { x: number; y: number; anchor: "middle" | "start" | "end" };
export type Placed = {
  width: number;
  height: number;
  boxes: Record<string, Box>;
  edges: { edge: ArchEdge; curve: Curve; label: EdgeLabelAt }[];
  group?: Box;
};

// Cell and node size in px. Wide: 6 columns fit the 982 px board column. Narrow: 3 lanes (336 px) fit inside the
// 341 px board card of a 390 px phone.
const WIDE = { w: 162, h: 116, nw: 118, nh: 88 };
const NARROW = { w: 112, h: 88, nw: 96, nh: 68 };
/** Room above the first row for the group's label. */
const TOP = 20;
const GROUP_PAD = 5;
/** How far each of two opposite edges sits from the middle. */
const TWIN = 18;
/** With `spread`, how far a bent edge's end moves from the middle of a side that another edge also uses. */
const PORT = { wide: 22, narrow: 18 };

export type PlacedTiers = {
  width: number;
  height: number;
  boxes: Record<string, Box>;
  /** `titleX`: where the title's middle sits from the box's left, on boards whose arrows run into the groups. */
  tiers: (ArchTier & { box: Box; titleX?: number })[];
  edges: { edge: ArchEdge; d: string; points: Point[]; label: EdgeLabelAt }[];
};

// The tiers board (AD-1). `top` holds a tier's title, `gap` is the clear band between two rows of tiers.
// Wide: columns of at most 190 px inside 972 px. Narrow: the tiers stacked, 336 px with a 24 px rail each side.
const TIER = { top: 28, bottom: 8, pad: 10 };
const TIER_WIDE = { nw: 112, nh: 88, row: 168, icon: 48, max: 972, cell: 190 };
export const TIER_ICON = { wide: TIER_WIDE.icon, narrow: 36 };
const TIER_NARROW = { nh: 72, gap: 32, width: 336, side: 24, rail: 14 };
/** Whether two level or upright runs lie on one line (6 px) and overlap, or leave too short a gap to read as two. */
const along = (a: Point[], b: Point[]) =>
  [0, 1].some((axis) => {
    const o = 1 - axis;
    if (![...a, ...b].every((q) => Math.abs(q[axis] - a[0][axis]) < 6)) return false;
    return Math.min(Math.max(a[0][o], a[1][o]), Math.max(b[0][o], b[1][o])) - Math.max(Math.min(a[0][o], a[1][o]), Math.min(b[0][o], b[1][o])) > -12;
  });
const runs = (points: Point[]) => points.slice(1).map((p, i) => [points[i], p]);
// On boards whose arrows run into the groups, many ends meet each node: an end may move off the icon's middle
// (`from`, `to`) and a level run off the middle of its band (`lane`) until no unrelated arrow lies along it.
const NUDGES = [0, -8, 8].flatMap((lane) => [0, -10, 10].flatMap((from) => [0, -10, 10].map((to) => ({ from, to, lane }))));
/** A tier title: at most `char` px a letter plus `extra` (short words run wide), `pad` clear px each side, a band `h` px tall. */
const TITLE = { char: 7, extra: 7, pad: 5, h: 22 };

const within = ([x, y]: Point, b: Box) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;
/** Whether any run of a level-and-upright polyline passes through the box. */
const crosses = (points: Point[], b: Box) =>
  points.slice(1).some(([x, y], i) => {
    const [u, v] = points[i];
    return Math.min(x, u) < b.x + b.w && Math.max(x, u) > b.x && Math.min(y, v) < b.y + b.h && Math.max(y, v) > b.y;
  });

/** The polyline from where it leaves the box its first point sits in. */
function leave(points: Point[], b: Box): Point[] {
  let i = 0;
  while (i < points.length - 2 && within(points[i + 1], b)) i++;
  const [[x0, y0], [x1, y1]] = [points[i], points[i + 1]];
  const start: Point = y0 === y1 ? [x1 > x0 ? b.x + b.w : b.x, y0] : [x0, y1 > y0 ? b.y + b.h : b.y];
  return [start, ...points.slice(i + 1)];
}

/** A polyline with its elbows rounded by up to 8 px. */
function elbowPath(points: Point[]) {
  const toward = ([x, y]: Point, [u, v]: Point, r: number) => {
    const k = r / Math.hypot(u - x, v - y);
    return `${x + (u - x) * k} ${y + (v - y) * k}`;
  };
  const length = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const corners = points.slice(1, -1).map((p, i) => {
    const [before, after] = [points[i], points[i + 2]];
    const r = Math.min(8, length(before, p) / 2, length(p, after) / 2);
    return `L${toward(p, before, r)}Q${p.join(" ")} ${toward(p, after, r)}`;
  });
  return `M${points[0].join(" ")}${corners.join("")}L${points.at(-1)!.join(" ")}`;
}

export function placeTiers(topic: TopicArch, narrow: boolean): PlacedTiers {
  const { top, bottom, pad } = TIER;
  const nh = narrow ? TIER_NARROW.nh : TIER_WIDE.nh;
  const gap = narrow ? TIER_NARROW.gap : TIER_WIDE.row - top - nh - bottom;
  const icon = narrow ? TIER_ICON.narrow : TIER_ICON.wide;
  const declared = topic.tiers!;
  const tierOf: Record<string, number> = Object.fromEntries(declared.flatMap((t, i) => t.nodes.map((id) => [id, i])));
  const missing = topic.nodes.filter((n) => !(n.id in tierOf));
  if (missing.length) throw new Error(`${topic.slug}: no tier names ${missing.map((n) => n.id).join(", ")}`);

  const boxes: Record<string, Box> = {};
  let tiers: PlacedTiers["tiers"];
  let width: number;
  let height: number;
  let cell = 0;
  if (narrow) {
    width = TIER_NARROW.width;
    const inner = width - 2 * TIER_NARROW.side;
    const h = top + nh + bottom;
    tiers = declared.map((tier, i) => {
      const y = i * (h + gap);
      const slot = inner / tier.nodes.length;
      const w = Math.min(104, slot - 4);
      tier.nodes.forEach((id, j) => {
        boxes[id] = { x: TIER_NARROW.side + j * slot + (slot - w) / 2, y: y + top, w, h: nh };
      });
      return { ...tier, box: { x: TIER_NARROW.side, y, w: inner, h } };
    });
    height = tiers.at(-1)!.box.y + h;
  } else {
    const columns = Math.max(...topic.nodes.map((n) => n.at[0])) + 1;
    cell = Math.min(TIER_WIDE.cell, Math.floor(TIER_WIDE.max / columns));
    for (const { id, at: [c, r] } of topic.nodes) {
      boxes[id] = { x: c * cell + (cell - TIER_WIDE.nw) / 2, y: top + r * TIER_WIDE.row, w: TIER_WIDE.nw, h: nh };
    }
    tiers = declared.map((tier) => {
      const members = tier.nodes.map((id) => boxes[id]);
      const x = Math.min(...members.map((b) => b.x)) - pad;
      const y = Math.min(...members.map((b) => b.y)) - top;
      const w = Math.max(...members.map((b) => b.x + b.w)) + pad - x;
      return { ...tier, box: { x, y, w, h: Math.max(...members.map((b) => b.y + b.h)) + bottom - y } };
    });
    width = columns * cell;
    height = Math.max(...tiers.map((t) => t.box.y + t.box.h));
  }

  // An edge runs between the two icons' middles, and the first level-and-upright route that is clear wins.
  const rails = [0, 0];
  const routed: { edge: ArchEdge; points: Point[] }[] = [];
  const edges = topic.edges.map((edge) => {
    const { from, to } = edge;
    const twin = topic.edges.some((e) => e.from === to && e.to === from) ? (from < to ? 8 : -8) : 0;
    const middle = (id: string): Point => [boxes[id].x + boxes[id].w / 2 + twin, boxes[id].y + icon / 2 + twin];
    const apart = tierOf[from] !== tierOf[to];
    const ends = [tiers[tierOf[from]], tiers[tierOf[to]]];
    const obstacles = [
      ...topic.nodes.filter((n) => n.id !== from && n.id !== to).map((n) => boxes[n.id]),
      ...tiers.filter((t, i) => t.label && i !== tierOf[from] && i !== tierOf[to]).map((t) => t.box),
    ];
    // Where arrows stop at borders, a bend inside one of the two tiers would leave an end that points at no node.
    const clear = (route: Point[]) =>
      !obstacles.some((box) => crosses(route, box)) &&
      !(apart && !topic.endsOnNodes && route.slice(1, -1).some((p) => ends.some((t) => t.label && within(p, t.box))));
    // Only a fan out (one source) or a fan in (one target) of one kind may share a run: a check's input drawn on a
    // data path reads as that path feeding the check.
    const kin = (e: ArchEdge) => e.kind === edge.kind && (e.from === from || e.to === to);
    const free = (route: Point[]) => !topic.endsOnNodes || !routed.some((o) => !kin(o.edge) && runs(route).some((r) => runs(o.points).some((s) => along(r, s))));

    let route: Point[] | undefined;
    // Every nudge of the short routes is tried before any side rail.
    const nudges = topic.endsOnNodes ? NUDGES : NUDGES.slice(0, 1);
    for (const [nudge, aside] of [false, true].flatMap((aside) => nudges.map((n) => [n, aside] as const))) {
      const a = middle(from).map((v) => v + nudge.from) as Point;
      const b = middle(to).map((v) => v + nudge.to) as Point;
      const [ax, ay] = a;
      const [bx, by] = b;
      const down = by >= ay;
      // The middle of the clear band under (or over) a node's tier.
      const band = (id: string, under: boolean) => (under ? boxes[id].y + nh + bottom + gap / 2 : boxes[id].y - top - gap / 2) + nudge.lane;
      const vhv = (y: number): Point[] => [a, [ax, y], [bx, y], b];
      const hvh = (x: number): Point[] => [a, [x, ay], [x, by], b];
      const drops = [vhv(band(from, down)), vhv(band(to, by === ay || !down))];
      // shortcut: two side rails a side on a phone; a third would leave the board (the tiers tests catch it).
      const sides = narrow ? [hvh(TIER_NARROW.rail - 8 * rails[0]), hvh(width - TIER_NARROW.rail + 8 * rails[1])] : [];
      const step = ((bx < ax ? -1 : 1) * cell) / 2;
      const level = narrow ? [] : [hvh(ax + step), hvh(bx - step)];
      const candidates: Point[][] = [
        ...(ax === bx || ay === by ? [[a, b]] : []),
        ...(narrow ? [...drops, ...sides] : bx > ax ? [...level, ...drops] : [...drops, ...level]),
        ...(narrow ? [] : [[a, [bx, ay] as Point, b], [a, [ax, by] as Point, b]]),
      ];
      route = candidates.find((r) => sides.includes(r) === aside && clear(r) && free(r));
      if (!route) continue;
      const rail = sides.indexOf(route);
      if (rail >= 0) rails[rail]++;
      break;
    }
    if (!route) throw new Error(`${topic.slug}: no clear route from ${from} to ${to}`);
    // Between tiers an arrow stops at the tier's border, unless the topic runs it on to the node; else just clear of
    // the icon and name.
    const stop = (id: string): Box => {
      const tier = tiers[tierOf[id]];
      if (apart && tier.label && !topic.endsOnNodes) return tier.box;
      const half = icon / 2 + 8;
      return { x: middle(id)[0] - half, y: boxes[id].y - 2, w: 2 * half, h: nh + 4 };
    };
    const points = leave(leave(route, stop(from)).reverse(), stop(to)).reverse();

    routed.push({ edge, points });
    const length = ([[x, y], [u, v]]: Point[]) => Math.abs(u - x) + Math.abs(v - y);
    const [[x0, y0], [x1, y1]] = runs(points).reduce((best, run) => (length(run) > length(best) ? run : best));
    const label: EdgeLabelAt = y0 === y1 ? { x: (x0 + x1) / 2, y: y0 - 5, anchor: "middle" } : { x: x0 + 6, y: (y0 + y1) / 2 + 4, anchor: "start" };
    return { edge, d: elbowPath(points), points, label };
  });

  // A route may run under the last row; the board then grows to hold it.
  if (topic.endsOnNodes) height = Math.max(height, ...edges.flatMap((e) => e.points.map(([, y]) => y + 8)));

  // An arrow that runs into a group may pass its title's band: the title moves to the clear spot nearest the middle.
  // shortcut: a one-node group with an arrow over or under its node has no such spot and throws; move the node.
  for (const tier of topic.endsOnNodes ? tiers.filter((t) => t.label) : []) {
    const { x, y, w } = tier.box;
    const half = (tier.label!.length * TITLE.char + TITLE.extra) / 2 + TITLE.pad;
    const room = Math.max(0, Math.floor(w / 2 - half) + 1);
    const centre = Array.from({ length: room }, (_, i) => [w / 2 + i, w / 2 - i])
      .flat()
      .find((c) => !edges.some((e) => crosses(e.points, { x: x + c - half, y, w: 2 * half, h: TITLE.h })));
    if (centre === undefined) throw new Error(`${topic.slug}: no clear place for the ${tier.label} title`);
    tier.titleX = centre;
  }

  return { width, height, boxes, tiers, edges };
}

/** Beside the longer leg of a bent edge, on the side the curve turns away from. */
function labelBeside(from: Point, corner: Point, to: Point): EdgeLabelAt {
  const run = (a: Point, b: Point) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
  const [end, other] = run(from, corner) >= run(corner, to) ? [from, to] : [to, from];
  if (end[1] === corner[1]) return { x: (end[0] + corner[0]) / 2, y: corner[1] + (other[1] > corner[1] ? -5 : 13), anchor: "middle" };
  const left = other[0] > corner[0];
  return { x: corner[0] + (left ? -5 : 5), y: (end[1] + corner[1]) / 2 + 4, anchor: left ? "end" : "start" };
}

export function place(topic: TopicArch, narrow: boolean): Placed {
  const m = narrow ? NARROW : WIDE;
  const cell = ({ at: [col, row] }: ArchNode): Point => (narrow ? [row, col] : [col, row]);
  const boxes: Record<string, Box> = {};
  const taken = new Set<string>();
  for (const node of topic.nodes) {
    const [c, r] = cell(node);
    taken.add(`${c},${r}`);
    boxes[node.id] = { x: c * m.w + (m.w - m.nw) / 2, y: TOP + r * m.h, w: m.nw, h: m.nh };
  }
  const byId = Object.fromEntries(topic.nodes.map((n) => [n.id, n]));

  /** The side each end of an edge uses. A bent edge goes across then down, unless a node sits at that corner. */
  const route = (edge: ArchEdge) => {
    const [ac, ar] = cell(byId[edge.from]);
    const [bc, br] = cell(byId[edge.to]);
    const lr = (right: boolean) => (right ? "right" : "left");
    const tb = (down: boolean) => (down ? "bottom" : "top");
    if (ar === br) return { across: true, sides: [lr(bc > ac), lr(bc < ac)] };
    if (ac === bc) return { across: false, sides: [tb(br > ar), tb(br < ar)] };
    if (edge.sCurve) return { across: !narrow, sides: narrow ? [tb(br > ar), tb(br < ar)] : [lr(bc > ac), lr(bc < ac)] };
    const across = !taken.has(`${bc},${ar}`);
    return { across, sides: across ? [lr(bc > ac), tb(br < ar)] : [tb(br > ar), lr(bc < ac)] };
  };
  const used: Record<string, number> = {};
  for (const edge of topic.edges) {
    route(edge).sides.forEach((side, i) => {
      const key = `${i ? edge.to : edge.from} ${side}`;
      used[key] = (used[key] ?? 0) + 1;
    });
  }
  /** A bent end on a shared side leaves the middle toward its other node, so two edges never read as one line. */
  const shift = (id: string, other: string, side: string) => {
    if (!topic.spread || used[`${id} ${side}`] < 2) return 0;
    const axis = side === "left" || side === "right" ? 1 : 0;
    return Math.sign(cell(byId[other])[axis] - cell(byId[id])[axis]) * (narrow ? PORT.narrow : PORT.wide);
  };

  const edges = topic.edges.map((edge) => {
    const a = boxes[edge.from];
    const b = boxes[edge.to];
    const [ac, ar] = cell(byId[edge.from]);
    const [bc, br] = cell(byId[edge.to]);
    const mid = (box: Box): Point => [box.x + box.w / 2, box.y + box.h / 2];
    const [ax, ay] = mid(a);
    const [bx, by] = mid(b);
    const aSide = bc > ac ? a.x + a.w : a.x;
    const bSide = bc > ac ? b.x : b.x + b.w;
    const aEnd = br > ar ? a.y + a.h : a.y;
    const bEnd = br > ar ? b.y : b.y + b.h;
    if (ar === br || ac === bc) {
      // A request and its answer between one pair of nodes get a level lane each, bent the same way.
      const twin = topic.edges.some((e) => e.from === edge.to && e.to === edge.from);
      const lane = twin ? (edge.from < edge.to ? TWIN : -TWIN) : 0;
      const curve = ar === br
        ? threadCurve({ x: aSide, y: ay + lane }, { x: bSide, y: by + lane }, by + lane, "x")
        : threadCurve({ x: ax + lane, y: aEnd }, { x: bx + lane, y: bEnd }, bx + lane, "y");
      const [[x1, y1]] = curve;
      const middle = (i: 0 | 1) => (curve[0][i] + 3 * curve[1][i] + 3 * curve[2][i] + curve[3][i]) / 8;
      // A bent edge that joins this level one from another row takes its far stretch, and that stretch takes its word.
      const joins = topic.edges
        .filter((e) => ar === br && e.to === edge.to && e.from !== edge.from)
        .map((e) => cell(byId[e.from]))
        .find(([c, r]) => r !== br && (c - ac) * (bc - c) > 0 && taken.has(`${bc},${r}`));
      // A word hugs its own line; a pair's words go outside the pair, so neither can be read as the other's.
      const label: EdgeLabelAt = ar === br
        ? { x: joins ? (aSide + joins[0] * m.w + m.w / 2) / 2 : middle(0), y: lane > 0 ? middle(1) + 12 : y1 - 4, anchor: "middle" }
        : lane < 0
          ? { x: x1 - 5, y: middle(1) + 4, anchor: "end" }
          : { x: middle(0) + 5, y: middle(1) + 4, anchor: "start" };
      return { edge, curve, label };
    }
    const { across, sides } = route(edge);
    const out = shift(edge.from, edge.to, sides[0]);
    const into = shift(edge.to, edge.from, sides[1]);
    if (edge.sCurve) {
      // One S between the two facing sides.
      const curve = across
        ? threadCurve({ x: aSide, y: ay + out }, { x: bSide, y: by + into }, by + into, "x")
        : threadCurve({ x: ax + out, y: aEnd }, { x: bx + into, y: bEnd }, bx + into, "y");
      const label: EdgeLabelAt = { x: (curve[0][0] + curve[3][0]) / 2 + 5, y: (curve[0][1] + curve[3][1]) / 2 - 3, anchor: "start" };
      return { edge, curve, label };
    }
    const [from, corner, to]: [Point, Point, Point] = across
      ? [[aSide, ay + out], [bx + into, ay + out], [bx + into, bEnd]]
      : [[ax + out, aEnd], [ax + out, by + into], [bSide, by + into]];
    return { edge, curve: cornerCurve(from, corner, to), label: labelBeside(from, corner, to) };
  });

  let group: Box | undefined;
  if (topic.group) {
    const members = topic.group.nodes.map((id) => boxes[id]);
    const x = Math.min(...members.map((b) => b.x)) - GROUP_PAD;
    const y = Math.min(...members.map((b) => b.y)) - TOP + 2;
    group = {
      x,
      y,
      w: Math.max(...members.map((b) => b.x + b.w)) + GROUP_PAD - x,
      h: Math.max(...members.map((b) => b.y + b.h)) + GROUP_PAD - y,
    };
  }

  const cells = topic.nodes.map(cell);
  return {
    width: (Math.max(...cells.map(([c]) => c)) + 1) * m.w,
    height: TOP + Math.max(...cells.map(([, r]) => r)) * m.h + m.nh + GROUP_PAD + 1,
    boxes,
    edges,
    group,
  };
}
