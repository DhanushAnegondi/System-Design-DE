// The prototype's true orthographic camera and block geometry (Iceberg Table Inside Out.html:154-189, 239-265).
// Pure. viewBox is 900 x 700.
export type Vec = [number, number, number];
export type Angles = { a: number; e: number };
export type Camera = { r: Vec; u: Vec; v: Vec; scale: number; zc: number };

/** Half the width of a layer slab, item height, and the gap between layers when fully open. */
export const HALF = 120;
export const ITEM_H = 12;
const GAP = 78;
/** Bottom to top: data, manifests, manifest lists, metadata, catalog. */
export const LAYER_H = [44, 30, 26, 26, 16];

export const zBase = (k: number, ex: number) => LAYER_H.slice(0, k).reduce((sum, h) => sum + h, 0) + k * GAP * ex;
export const zTop = (k: number, ex: number) => zBase(k, ex) + LAYER_H[k];

/** `ex` is how far the block is open, 0 to 1. */
export function camera({ a, e, ex }: Angles & { ex: number }): Camera {
  const az = (a * Math.PI) / 180;
  const el = (e * Math.PI) / 180;
  return {
    v: [Math.cos(el) * Math.sin(az), -Math.cos(el) * Math.cos(az), Math.sin(el)],
    r: [Math.cos(az), Math.sin(az), 0],
    u: [-Math.sin(el) * Math.sin(az), Math.sin(el) * Math.cos(az), Math.cos(el)],
    scale: 1.3 - 0.32 * ex,
    zc: (zTop(4, ex) + ITEM_H) / 2,
  };
}

export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function project({ r, u, scale, zc }: Camera, x: number, y: number, z: number): [number, number] {
  const p: Vec = [x, y, z - zc];
  return [400 + scale * dot(r, p), 345 - scale * dot(u, p)];
}

const length = Math.hypot(0.45, -0.62, 0.64);
const LIGHT: Vec = [0.45 / length, -0.62 / length, 0.64 / length];

type Face = { id: "top" | "+x" | "-x" | "+y" | "-y"; n: Vec; corners: Vec[] };
// Corner indices pick [x0|x1][y0|y1][z0|z1].
const FACES: Face[] = [
  { id: "top", n: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { id: "+x", n: [1, 0, 0], corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { id: "-x", n: [-1, 0, 0], corners: [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]] },
  { id: "+y", n: [0, 1, 0], corners: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]] },
  { id: "-y", n: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
];

export const visibleFaces = (cam: Camera) => FACES.filter((f) => dot(f.n, cam.v) > 1e-3);

/** How much of a side face's colour is left under the one light: .62 in shadow to 1 facing it. */
export const shade = (n: Vec) => 0.62 + 0.38 * Math.max(0, dot(n, LIGHT));

export function facePoints(cam: Camera, face: Face, x: [number, number], y: [number, number], z: [number, number]) {
  return face.corners
    .map(([i, j, k]) => project(cam, x[i], y[j], z[k]).map((n) => n.toFixed(1)).join(","))
    .join(" ");
}

/** The target azimuth reached by the shortest rotation. */
export function shortestAzimuth(from: number, to: number) {
  let target = to;
  while (target - from > 180) target -= 360;
  while (from - target > 180) target += 360;
  return target;
}

/** A drag from `start` by (dx, dy) screen pixels; elevation stays between eye level and 75 degrees. */
export const dragCamera = (start: Angles, dx: number, dy: number): Angles => ({
  a: start.a - dx * 0.45,
  e: Math.max(0, Math.min(75, start.e + dy * 0.35)),
});

/**
 * Seen from the side, the grid's back rows hide behind the front row, so each row is raised above the one in
 * front as the camera comes down to eye level. Zero at the 3D elevation.
 */
export const rowLift = (row: number, e: number, ex: number) => row * (ITEM_H + 3) * Math.max(0, 1 - e / 20) * ex;

/** A cubic that leaves `from` and enters `to` vertically, living in the gap between two layers. */
export function curve(from: Vec, to: Vec): [Vec, Vec, Vec, Vec] {
  const bend = Math.max(8, Math.abs(from[2] - to[2])) * 0.6 * Math.sign(to[2] - from[2] || -1);
  return [from, [from[0], from[1], from[2] + bend], [to[0], to[1], to[2] - bend], to];
}

export function bezier(p: Vec[], t: number): Vec {
  const m = 1 - t;
  const w = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t];
  return [0, 1, 2].map((i) => w.reduce((sum, k, j) => sum + k * p[j][i], 0)) as Vec;
}
