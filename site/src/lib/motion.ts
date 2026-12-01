// DS 2.9 as TS constants, in ms. Mirrors the --d-* and --stagger-* tokens in styles/tokens.css.
export const duration = {
  fast: 260,
  cardIn: 300,
  cardOut: 200,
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
