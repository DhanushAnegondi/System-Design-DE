import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ThreadLab from "@/app/kit/thread/page";
import { FlowItem, Thread, ThreadStage } from "@/components/proto/thread/thread";

// A hand-driven requestAnimationFrame: `pending` is the frame loop, empty when the clock is stopped.
let pending = new Map<number, FrameRequestCallback>();
let now = 0;
let id = 0;
/** Runs frames 16 ms apart until `ms` have passed or nothing asks for another one. */
const advance = (ms: number) =>
  act(() => {
    for (const end = now + ms; now < end && pending.size; ) {
      now = Math.min(end, now + 16);
      const frames = [...pending.values()];
      pending = new Map();
      for (const frame of frames) frame(now);
    }
  });
/** The first frame of a loop carries no time. */
const start = () => advance(16);

const motion = (reduce: boolean) =>
  vi.stubGlobal("matchMedia", () => ({ matches: reduce }));

beforeEach(() => {
  pending = new Map();
  now = 0;
  motion(false);
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => (pending.set(++id, f), id));
  vi.stubGlobal("cancelAnimationFrame", (n: number) => void pending.delete(n));
  // jsdom has no geometry: a path 100 long running along x.
  Object.assign(SVGElement.prototype, {
    getTotalLength: () => 100,
    getPointAtLength: (d: number) => ({ x: d, y: 7 }),
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Props = { y?: number; rate?: number; paused?: boolean; snap?: boolean; items?: string[]; onArrive?: (id: string) => void; axis?: "x" | "y" };
const stage = ({ y = 190, rate, paused, snap, items = [], onArrive, axis }: Props = {}) => (
  <ThreadStage label="t" viewBox="0 0 1000 540" rate={rate} paused={paused} axis={axis}>
    <Thread from={{ x: 600, y: 164 }} to={{ x: 770, y }} snap={snap}>
      {items.map((label, i) => (
        <FlowItem key={label} label={label} delay={i * 320} onArrive={() => onArrive?.(label)} />
      ))}
    </Thread>
  </ThreadStage>
);
const path = () => document.querySelector("[data-thread] path")!.getAttribute("d");
const pills = () => [...document.querySelectorAll("[data-flow-item]")].filter((p) => p.getAttribute("visibility") !== "hidden");
const REST = "M600 164C685 164 685 190 770 190";
const MOVED = "M600 164C685 164 685 380 770 380";

describe("Thread", () => {
  it("rests without asking for a frame", () => {
    render(stage());
    expect(path()).toBe(REST);
    expect(document.querySelectorAll("[data-thread] circle")).toHaveLength(2);
    expect(pending.size).toBe(0);
  });

  it("bends to a new port, then settles and stops the clock", () => {
    const view = render(stage());
    view.rerender(stage({ y: 380 }));
    expect(path()).toBe(REST);
    start();
    advance(320);
    expect(path()).not.toBe(REST);
    expect(path()).not.toBe(MOVED);
    advance(800);
    expect(path()).toBe(MOVED);
    expect(document.querySelectorAll("[data-thread] circle")[1].getAttribute("cy")).toBe("380");
    expect(pending.size).toBe(0);
  });

  it("retargets mid-move from where it is", () => {
    const view = render(stage());
    view.rerender(stage({ y: 380 }));
    start();
    advance(320);
    const mid = path();
    view.rerender(stage({ y: 190 }));
    expect(path()).toBe(mid);
    advance(1200);
    expect(path()).toBe(REST);
  });

  it("holds still while paused and resumes", () => {
    const view = render(stage());
    view.rerender(stage({ y: 380 }));
    start();
    advance(320);
    const mid = path();
    view.rerender(stage({ y: 380, paused: true }));
    expect(pending.size).toBe(0);
    advance(5000);
    expect(path()).toBe(mid);
    view.rerender(stage({ y: 380 }));
    start();
    expect(path()).toBe(mid);
    advance(1200);
    expect(path()).toBe(MOVED);
  });

  it("snaps when told to", () => {
    const view = render(stage());
    view.rerender(stage({ y: 380, snap: true }));
    expect(path()).toBe(MOVED);
    expect(pending.size).toBe(0);
  });

  it("snaps under reduced motion", () => {
    motion(true);
    const view = render(stage());
    view.rerender(stage({ y: 380 }));
    expect(path()).toBe(MOVED);
    expect(pending.size).toBe(0);
  });

  it("runs vertically on a vertical stage", () => {
    render(stage({ axis: "y" }));
    expect(path()).toBe("M600 164C600 177 770 177 770 190");
  });
});

describe("FlowItem", () => {
  it("travels its thread once, in turn, then leaves and stops the clock", () => {
    const arrived: string[] = [];
    render(stage({ items: ["a", "b"], onArrive: (i) => arrived.push(i) }));
    start();
    advance(100);
    expect(pills().map((p) => p.textContent)).toEqual(["a"]);
    advance(900);
    expect(arrived).toEqual(["a"]);
    expect(pills().map((p) => p.textContent)).toEqual(["b"]);
    advance(2000);
    expect(arrived).toEqual(["a", "b"]);
    expect(pills()).toHaveLength(0);
    expect(pending.size).toBe(0);
  });

  it("sits on the thread at the eased distance", () => {
    render(stage({ items: ["a"] }));
    start();
    // 0.425 of 950 ms is 0.51875 of the 100 long path.
    for (let i = 0; i < 25; i++) advance(16);
    advance(3.75);
    const x = Number(/translate\(([\d.]+)/.exec(pills()[0].getAttribute("transform")!)![1]);
    expect(x).toBeCloseTo(51.875, 1);
  });

  it("freezes with the clock", () => {
    const view = render(stage({ items: ["a"] }));
    start();
    advance(320);
    const at = pills()[0].getAttribute("transform");
    view.rerender(stage({ items: ["a"], paused: true }));
    advance(5000);
    expect(pills()[0].getAttribute("transform")).toBe(at);
    expect(pending.size).toBe(0);
  });

  it("runs twice as fast at rate 2", () => {
    const arrived: string[] = [];
    render(stage({ items: ["a"], rate: 2, onArrive: (i) => arrived.push(i) }));
    start();
    advance(480);
    expect(arrived).toEqual(["a"]);
  });

  it("never arrives once the stage removes it", () => {
    const arrived = vi.fn();
    const view = render(stage({ items: ["a"], onArrive: arrived }));
    start();
    advance(320);
    view.rerender(stage({ onArrive: arrived }));
    advance(2000);
    expect(pills()).toHaveLength(0);
    expect(arrived).not.toHaveBeenCalled();
    expect(pending.size).toBe(0);
  });

  it("draws nothing under reduced motion and reports arrival at once", () => {
    motion(true);
    const arrived: string[] = [];
    render(stage({ items: ["a", "b"], onArrive: (i) => arrived.push(i) }));
    expect(pills()).toHaveLength(0);
    expect(arrived).toEqual(["a", "b"]);
    expect(pending.size).toBe(0);
  });
});

describe("/kit/thread/", () => {
  it("renders both layouts at rest with no frame loop", () => {
    render(<ThreadLab />);
    expect(document.querySelectorAll("svg[data-axis='x'] [data-thread]").length).toBeGreaterThan(0);
    expect(document.querySelectorAll("svg[data-axis='y'] [data-thread]").length).toBeGreaterThan(0);
    expect(pending.size).toBe(0);
  });
});
