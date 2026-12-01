import { add, dist, line, quad, unit, type Pt, type Seg } from './geom';

/** Polyline to segments with every corner rounded by an arc of radius r (or less on short runs). */
export function rounded(p: Pt[], r: number): Seg[] {
  const segs: Seg[] = [];
  let cur = p[0];
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1], v = p[i], b = p[i + 1], k = Math.min(r, dist(a, v) / 2, dist(v, b) / 2);
    const s = add(v, unit(v, a), k), e = add(v, unit(v, b), k);
    if (dist(s, cur) > 0.01) segs.push(line(cur, s));
    segs.push(quad(s, v, e));
    cur = e;
  }
  segs.push(line(cur, p[p.length - 1]));
  return segs;
}
