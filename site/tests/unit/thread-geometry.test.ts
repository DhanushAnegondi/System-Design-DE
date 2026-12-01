import { describe, expect, it } from "vitest";
import { headAt, itemProgress, portAt, replug, TIMING, threadPath } from "@/components/proto/thread/geometry";

// Every expectation is worked out by hand. A cubic bezier curve (x1,y1,x2,y2) at parameter 0.5 is
// x = 0.375 x1 + 0.375 x2 + 0.125, y = 0.375 y1 + 0.375 y2 + 0.125, so:
//   thread ease (.32,.72,0,1):  at 0.245 of the time, 0.77 of the way
//   item ease (.45,.05,.35,1):  at 0.425 of the time, 0.51875 of the way
const from = { x: 600, y: 164 };
const to = { x: 770, y: 190 };

describe("threadPath", () => {
  it("is flat at both ports, control points half way along", () => {
    expect(threadPath(from, to, 190, "x")).toBe("M600 164C685 164 685 190 770 190");
  });

  it("lets the second control point trail the port, which bends the thread", () => {
    expect(threadPath(from, { x: 770, y: 380 }, 190, "x")).toBe("M600 164C685 164 685 190 770 380");
  });

  it("swaps the axes for the vertical layout", () => {
    expect(threadPath({ x: 100, y: 0 }, { x: 160, y: 200 }, 160, "y")).toBe("M100 0C100 100 160 100 160 200");
  });
});

describe("portAt", () => {
  it("spreads the ports of one box 22 apart around its centre", () => {
    expect(portAt(190, 0, 1)).toBe(190);
    expect([0, 1].map((i) => portAt(190, i, 2))).toEqual([179, 201]);
    expect([0, 1, 2].map((i) => portAt(190, i, 3))).toEqual([168, 190, 212]);
  });
});

describe("replug", () => {
  const start = { end: 190, ctrl: 190 };

  it("has the demo's timing", () => {
    expect(TIMING).toEqual({ replug: 950, lag: 120, travel: 950, pitch: 320 });
  });

  it("starts where the thread is", () => {
    expect(replug(start, 380, 0)).toEqual({ end: 190, ctrl: 190, done: false });
  });

  it("moves the port first and the control point 120 ms later", () => {
    // 0.245 * 950 = 232.75 ms: the port is 190 + 190 * 0.77 = 336.3.
    const mid = replug(start, 380, 232.75);
    expect(mid.end).toBeCloseTo(336.3, 2);
    expect(mid.ctrl).toBeGreaterThan(190);
    expect(mid.ctrl).toBeLessThan(mid.end);
    expect(replug(start, 380, 232.75 + 120).ctrl).toBeCloseTo(336.3, 2);
    expect(replug(start, 380, 60).ctrl).toBe(190);
  });

  it("settles at 1070 ms and not before", () => {
    expect(replug(start, 380, 950)).toMatchObject({ end: 380, done: false });
    expect(replug(start, 380, 1069).done).toBe(false);
    expect(replug(start, 380, 1070)).toEqual({ end: 380, ctrl: 380, done: true });
  });

  it("retargets mid-move from the current port and control point", () => {
    expect(replug({ end: 300, ctrl: 250 }, 190, 0)).toEqual({ end: 300, ctrl: 250, done: false });
    expect(replug({ end: 300, ctrl: 250 }, 190, 1070)).toEqual({ end: 190, ctrl: 190, done: true });
  });
});

describe("itemProgress", () => {
  it("is not on the thread before its start or after it lands", () => {
    expect(itemProgress(319, 320)).toBeNull();
    expect(itemProgress(1270, 320)).toBeNull();
  });

  it("goes from 0 through the in-out curve over 950 ms", () => {
    expect(itemProgress(320, 320)).toBe(0);
    expect(itemProgress(320 + 403.75, 320)).toBeCloseTo(0.51875, 4);
    expect(itemProgress(320 + 949, 320)).toBeCloseTo(1, 3);
  });
});

// A level thread is one arc: both control points pushed the same way by min(8, half-length / 6), rounded.
describe("ports that line up", () => {
  it("are joined by one slight arc, and keep both ports", () => {
    expect(threadPath({ x: 600, y: 402 }, { x: 770, y: 402 }, 402, "x")).toBe("M600 402C685 410 685 410 770 402");
    expect(threadPath({ x: 180, y: 104 }, { x: 180, y: 200 }, 180, "y")).toBe("M180 104C188 152 188 152 180 200");
    // A 48 px gap bends by 4 only.
    expect(threadPath({ x: 0, y: 0 }, { x: 48, y: 0 }, 0, "x")).toBe("M0 0C24 4 24 4 48 0");
  });
});

describe("headAt", () => {
  it("turns the head along the curve's real end tangent", () => {
    expect(headAt("M0 0C50 0 50 20 100 20")).toBe("translate(100 20) rotate(0)");
    expect(headAt("M0 0C0 20 10 20 10 40")).toBe("translate(10 40) rotate(90)");
    // atan2(-8, 50) is -9.09 degrees.
    expect(headAt("M300 100C350 108 350 108 400 100")).toBe("translate(400 100) rotate(-9.1)");
  });
});
