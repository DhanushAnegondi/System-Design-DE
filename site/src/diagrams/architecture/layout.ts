// Pure placement from stage (column) and lane (row); no node position lives in JSX (03 section 5.1).
import { cornerCurve, curvePath, headAt, threadPath } from "../../components/proto/thread/geometry";
import type { ArchitectureData } from "./types";

const W = 168;
const H = 128;
const GAP_X = 56;
// Mid-width screens (the frame is 900 to 1100 px): narrower boxes and gaps so five stages fit without a sideways scroll.
// The gap clears the widest stacked edge label (tests/unit/architecture-layout.test.ts checks it from the data).
const COMPACT = { w: 134, gapX: 58 };
// Viewport minus the frame: sidebar 256 (lg:ml-64) + gutters 48 (sm:px-6) + border 2 + scrollbar 15 + 2 spare; a test reads the shell classes.
export const FRAME_CHROME = 323;
const GAP_Y = 40;
const PAD = 24;

export type Box = { x: number; y: number; w: number; h: number };

// Narrow screens: stages run top to bottom and lanes left to right, 340 px wide with two lanes.
const V = { w: 160, h: 88, gapX: 12, gapY: 32, pad: 4 };

export function layout(data: ArchitectureData, vertical = false, compact = false) {
  const [w, gapX] = compact ? [COMPACT.w, COMPACT.gapX] : [W, GAP_X];
  const nodes: Record<string, Box> = {};
  for (const n of data.nodes) {
    nodes[n.id] = vertical
      ? { x: V.pad + n.lane * (V.w + V.gapX), y: V.pad + n.stage * (V.h + V.gapY), w: V.w, h: V.h }
      : { x: PAD + n.stage * (w + gapX), y: PAD + n.lane * (H + GAP_Y), w, h: H };
  }
  const edges: Record<string, string> = {};
  const heads: Record<string, string> = {};
  // Where an edge's label sits: centred above its horizontal run, `stacked` one word per line so it stays clear
  // of the boxes at both ends, or `end`: to the left of a downward run.
  const labels: Record<string, { x: number; y: number; stacked: boolean; end?: boolean }> = {};
  for (const e of data.edges) {
    const a = nodes[e.from];
    const b = nodes[e.to];
    // shortcut: forward stages only, and the bend assumes the cell at (target stage, source lane) is empty;
    // add real routing when a data file has a backward, same-stage or blocked edge.
    if (vertical) {
      const x = a.x + a.w / 2;
      const y = b.y + b.h / 2;
      const straight = a.x === b.x;
      const tip = a.x < b.x ? b.x : b.x + b.w;
      edges[e.id] = straight
        ? threadPath({ x, y: a.y + a.h }, { x, y: b.y }, x, "y")
        : curvePath(cornerCurve([x, a.y + a.h], [x, y], [tip, y]));
      heads[e.id] = headAt(edges[e.id]);
      labels[e.id] = straight
        ? { x: x - 8, y: (a.y + a.h + b.y) / 2 + 4, stacked: false, end: true }
        // Below the run, as the curve comes down from above it. Stacked lines grow upwards, so start low enough.
        : { x: (x + tip) / 2, y: y + 14 + 13 * ((e.label?.split(" ").length ?? 1) - 1), stacked: true };
      continue;
    }
    const level = a.y === b.y;
    const y = a.y + a.h / 2;
    const [x, tip] = [b.x + b.w / 2, a.y < b.y ? b.y : b.y + b.h];
    edges[e.id] = level
      ? threadPath({ x: a.x + a.w, y }, { x: b.x, y }, y, "x")
      : curvePath(cornerCurve([a.x + a.w, y], [x, y], [x, tip]));
    heads[e.id] = headAt(edges[e.id]);
    // On the side of the start run that the curve turns away from. Stacked lines grow upwards, so a label below the
    // wire starts one line lower for each extra word.
    const below = y + 16 + 13 * ((e.label?.split(" ").length ?? 1) - 1);
    labels[e.id] = { x: (a.x + a.w + (level ? b.x : x)) / 2, y: level || a.y < b.y ? y - 6 : below, stacked: true };
  }
  const boxes = Object.values(nodes);
  const pad = vertical ? V.pad : PAD;
  return {
    nodes,
    edges,
    heads,
    labels,
    width: Math.max(...boxes.map((n) => n.x + n.w)) + pad,
    height: Math.max(...boxes.map((n) => n.y + n.h)) + pad,
  };
}
