// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { progress, useStepClock, useTween } from "@/components/proto/iceberg/iceberg-block/motion";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function moving() {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout"] });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
}
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe("iceberg motion", () => {
  it("eases on cubic-bezier(0.32, 0.72, 0, 1)", () => {
    // By hand from the Bezier polynomial: parameter 0.25 is (0.150625, 0.46), parameter 0.5 is (0.245, 0.77).
    expect(progress(150.625, 0, 1000)).toBeCloseTo(0.46, 3);
    expect(progress(245, 0, 1000)).toBeCloseTo(0.77, 3);
    expect(progress(-5, 0, 1000)).toBe(0);
    expect(progress(2000, 0, 1000)).toBe(1);
  });

  it("runs the step clock in milliseconds and rests at Infinity", () => {
    moving();
    const hook = renderHook(({ i }) => useStepClock(i, 1000), { initialProps: { i: 0 } });
    expect(hook.result.current).toBe(Infinity);
    hook.rerender({ i: 1 });
    wait(500);
    expect(hook.result.current).toBeGreaterThan(450);
    expect(hook.result.current).toBeLessThan(550);
    wait(700);
    expect(hook.result.current).toBe(Infinity);
  });

  it("moves a number to its target on the curve, and a new target takes over from where it is", () => {
    moving();
    const hook = renderHook(() => useTween({ a: 0 }));
    act(() => hook.result.current.to({ a: 100 }, 1000));
    wait(245);
    expect(hook.result.current.value.a).toBeGreaterThan(70);
    expect(hook.result.current.value.a).toBeLessThan(82);
    act(() => hook.result.current.to({ a: 0 }, 100));
    wait(200);
    expect(hook.result.current.value.a).toBe(0);
  });
});
