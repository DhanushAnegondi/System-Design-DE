// The method page's worked numbers and walkthrough. Expected values are worked by hand from the stated assumptions.
import { describe, expect, it } from "vitest";
import { BUDGET, type MethodFrame, scene, size, STEPS, trace } from "@/components/stages/interview-method/scenes";

describe("the interview method page", () => {
  it("sizes the cold-chain readings from its assumptions", () => {
    // 400 x 30 = 12,000 fridges; one reading each 10 s = 1,200/s; x 86,400 s; x 200 bytes; x 730 days.
    expect(size()).toMatchObject({ fridges: 12000, perSecond: 1200, perDay: 103680000, gbPerDay: 20.7, tbTwoYears: 15.1, lateAfterAnHour: 10800 });
  });

  it("covers all six steps once, in order, before it zooms or answers a challenge", () => {
    expect(STEPS).toHaveLength(6);
    expect(trace.steps.map((s) => s.id)).toEqual(["needs", "flow", "model", "storage", "quality", "failure", "wide", "zoom-flow", "zoom-failure", "push"]);
    expect((scene.frames as MethodFrame[]).slice(1, 7).map((f) => f.at_)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("keeps every panel line short enough for the phone drawing", () => {
    for (const f of scene.frames) for (const line of f.lines) expect(line.length, `${f.id}: ${line}`).toBeLessThanOrEqual(30);
  });
});

describe("the alert path budget", () => {
  it("splits the 2 minute deadline with nothing over or missing", () => {
    expect(BUDGET.map(([, s]) => s)).toEqual([10, 10, 30, 20, 50]);
    expect(BUDGET.reduce((total, [, s]) => total + s, 0)).toBe(120);
  });
});
