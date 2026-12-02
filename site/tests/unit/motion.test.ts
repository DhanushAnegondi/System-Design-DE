// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { duration, durations, ease, spring } from "../../src/lib/motion";

const css = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../../src/styles/${name}`, import.meta.url)), "utf8");

// Typed by hand from docs/plan/02-design-system.md section 2.9, in ms.
const spec = {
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
};
const cssName = (key: string) =>
  (key.startsWith("stagger") ? "--" : "--d-") + key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

const stubReduced = (matches: boolean) =>
  vi.stubGlobal("window", {
    matchMedia: (q: string) => ({ matches: matches && q === "(prefers-reduced-motion: reduce)" }),
  });
afterEach(() => vi.unstubAllGlobals());

describe("motion constants", () => {
  it("carry the durations, curve and spring of DS 2.9", () => {
    expect(duration).toEqual(spec);
    expect(ease.hl).toEqual([0.32, 0.72, 0, 1]);
    expect(spring).toEqual({ stiffness: 100, damping: 18, mass: 1, maxLiftPx: 14 });
  });

  it("maps every duration to --d-rm under reduced motion", () => {
    const reduced = durations(true);
    expect(Object.keys(reduced)).toEqual(Object.keys(spec));
    expect(new Set(Object.values(reduced))).toEqual(new Set([10]));
    expect(durations(false)).toEqual(spec);
  });

  it("reads the viewer's preference when not told", () => {
    stubReduced(true);
    expect(durations().travel).toBe(10);
    stubReduced(false);
    expect(durations().travel).toBe(950);
  });

  it("keeps full durations where there is no window (server render)", () => {
    vi.stubGlobal("window", undefined);
    expect(durations().travel).toBe(950);
  });

  it("agrees with tokens.css, and theme.css reduces every duration token", () => {
    const tokens = css("tokens.css");
    const theme = css("theme.css");
    const rm = theme.slice(theme.indexOf("prefers-reduced-motion: reduce"));
    for (const [key, ms] of Object.entries(spec)) {
      expect(tokens).toContain(`${cssName(key)}: ${ms}ms;`);
      if (key !== "rm") expect(rm).toContain(`${cssName(key)}: var(--d-rm);`);
    }
    const declared = [...tokens.matchAll(/(--(?:d|stagger)-[a-z-]+):/g)].map((m) => m[1]);
    expect(new Set(declared)).toEqual(new Set(Object.keys(spec).map(cssName)));
  });
});
