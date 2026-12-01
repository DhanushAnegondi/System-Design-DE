import { overlaps, type Box, type Pt } from './geom';

/**
 * The push rule: boxes closer than `gap` to a box that moved (or grew) are pushed away along the shorter way out, and
 * each pushed box pushes the next. `fixed` boxes never move. Returns the new top-left of every box that moved.
 */
export function pushApart(boxes: Box[], fixed: string[], gap = 40, rounds = 60): Map<string, Pt> {
  const bs = boxes.map((b) => ({ ...b }));
  const rank = new Map<string, number>(fixed.map((id) => [id, 0]));
  const moved = new Map<string, Pt>();
  for (let it = 0; it < rounds; it++) {
    let any = false;
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], b = bs[j];
      if (!overlaps(a, b, gap - 0.5)) continue;
      const ra = rank.get(a.id), rb = rank.get(b.id);
      if (ra === 0 && rb === 0) continue;
      // the higher-ranked (earlier settled) box stays; between two unsettled boxes the lower / righter one moves
      const aStays = (ra ?? Infinity) < (rb ?? Infinity) || (ra === rb && a.y + a.x <= b.y + b.x);
      const [s, m] = aStays ? [a, b] : [b, a];
      const right = m.x + m.w / 2 >= s.x + s.w / 2, down = m.y + m.h / 2 >= s.y + s.h / 2;
      const dx = right ? s.x + s.w + gap - m.x : s.x - gap - m.w - m.x;
      const dy = down ? s.y + s.h + gap - m.y : s.y - gap - m.h - m.y;
      if (Math.abs(dx) < Math.abs(dy)) m.x += dx; else m.y += dy;
      rank.set(m.id, Math.min(rank.get(m.id) ?? Infinity, (rank.get(s.id) ?? 1) + 1));
      moved.set(m.id, { x: m.x, y: m.y });
      any = true;
    }
    if (!any) break;
  }
  return moved;
}
