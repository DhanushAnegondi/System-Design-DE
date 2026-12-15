// DS 2.9 as TS constants, in ms. Mirrors the --d-* and --stagger-* tokens in styles/tokens.css.
export const duration = {
  fast: 260,
  cardIn: 300,
  cardOut: 200,
  rise: 280,
  paint: 350,
  fade: 500,
  vanish: 550,
  enter: 700,
  camera: 900,
  view: 1000,
  travel: 950,
  travelBatch: 1050,
  travelGhost: 1150,
  scanStep: 250,
  scanPitch: 650,
  scanHold: 1400,
  staggerRow: 40,
  staggerRowMax: 50,
  rm: 10,
} as const;

// --ease-in, --ease-out and --ease-inout are unmeasured (DS 2.9), so only the signature curve is here.
export const ease = { hl: [0.32, 0.72, 0, 1] } as const;
export const spring = { stiffness: 100, damping: 18, mass: 1, maxLiftPx: 14 } as const;

/**
 * DS 6.1 "Enter": a concept or question page's one entrance at first paint. The header's children rise in turn,
 * then the stage plate; globals.css runs it (CSS only, so it plays before hydration).
 */
export const pageEnter = { items: 5, stagger: duration.staggerRow, rise: duration.rise } as const;
export const pageEnterTotal = (pageEnter.items - 1) * pageEnter.stagger + pageEnter.rise;

/**
 * DS 6.1 "Map assemble": the home course map's one load animation, in ms from first paint. Nodes Appear in flow
 * order, each wire draws when its target node appears, then one packet Travels the whole flow and lands, and the
 * counters Count at the landing (6.2 rule 2). After `mapAssembleTotal` the map is still.
 */
export const mapAssemble = {
  stagger: duration.staggerRowMax,
  node: duration.cardIn,
  wire: duration.fast,
  lane: duration.paint,
  packetAt: 540,
  packet: duration.travel,
  settle: duration.fast,
} as const;
export const mapLanding = mapAssemble.packetAt + mapAssemble.packet;
export const mapAssembleTotal = mapLanding + mapAssemble.settle;

export type Durations = Record<keyof typeof duration, number>;

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function durations(reduced: boolean = prefersReducedMotion()): Durations {
  if (!reduced) return { ...duration };
  return Object.fromEntries(Object.keys(duration).map((key) => [key, duration.rm])) as Durations;
}

/** Without matchMedia (server, jsdom) nothing animates. */
export const reducedMotion = () => globalThis.window?.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;

/** CSS cubic-bezier(): finds the curve parameter for `x` by halving, then returns its y. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, u: number) => 3 * (1 - u) ** 2 * u * a + 3 * (1 - u) * u ** 2 * b + u ** 3;
  return (x: number) => {
    if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      if (at(x1, x2, mid) < x) lo = mid;
      else hi = mid;
    }
    return at(y1, y2, lo);
  };
}
