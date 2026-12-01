// Q-11: a card given bounds (the drawing) stays inside them, so it never covers the toggles above or the controls below.
import { describe, expect, it } from "vitest";
import { placeCard } from "@/components/proto/cards/inspect-card";

const wide = { mode: "anchor" as const, width: 380, height: 200, viewportWidth: 1440, viewportHeight: 900 };
const wideBounds = { x: 24, y: 200, width: 1392, height: 346 };
const narrow = { mode: "anchor" as const, width: 366, height: 200, viewportWidth: 390, viewportHeight: 844 };
const narrowBounds = { x: 16, y: 100, width: 358, height: 584 };

describe("placeCard with bounds", () => {
  it("goes beside the anchor, right first, and is held inside the bounds", () => {
    const anchor = { x: 300, y: 400, width: 168, height: 128 };
    // x = 300 + 168 + 14; centred y would be 364, the lowest top inside the bounds is 200 + 346 - 200.
    expect(placeCard({ ...wide, anchor, bounds: wideBounds })).toEqual({ x: 482, y: 346, side: "right" });
  });

  it("goes left when the right side has no room", () => {
    const anchor = { x: 1100, y: 400, width: 168, height: 128 };
    expect(placeCard({ ...wide, anchor, bounds: wideBounds })).toEqual({ x: 706, y: 346, side: "left" });
  });

  it("with no side room goes below the anchor, or above it near the bottom of the bounds", () => {
    const top = { x: 200, y: 108, width: 150, height: 88 };
    expect(placeCard({ ...narrow, anchor: top, bounds: narrowBounds })).toEqual({ x: 18, y: 210, side: "bottom" });
    const bottom = { x: 200, y: 588, width: 150, height: 88 };
    expect(placeCard({ ...narrow, anchor: bottom, bounds: narrowBounds })).toEqual({ x: 18, y: 374, side: "top" });
  });
});

// A 1440 wide drawing, the Extract node, its three edges: in from the left, down from above, out to the right.
describe("placeCard with edges to keep clear", () => {
  const anchor = { x: 412, y: 368, width: 168, height: 128 };
  const avoid = [
    anchor,
    { x: 356, y: 426, width: 56, height: 12 },
    { x: 356, y: 258, width: 140, height: 110 },
    { x: 580, y: 426, width: 56, height: 12 },
  ];
  const input = { ...wide, anchor, bounds: wideBounds, width: 320, height: 160 };
  const overlaps = (x: number, y: number) =>
    avoid.filter((r) => x < r.x + r.width && r.x < x + input.width && y < r.y + r.height && r.y < y + input.height);

  it("moves up beside the node rather than lie on its outgoing edge", () => {
    expect(overlaps(594, 352)).not.toEqual([]); // the position without `avoid`
    const { x, y } = placeCard({ ...input, avoid });
    expect(overlaps(x, y)).toEqual([]);
    expect([x, y]).toEqual([594, 200]);
  });

  it("goes past the outgoing edge when a tall card fits nowhere beside the node", () => {
    const { x, y } = placeCard({ ...input, height: 340, avoid });
    expect(y).toBeGreaterThanOrEqual(wideBounds.y);
    expect(y + 340).toBeLessThanOrEqual(wideBounds.y + wideBounds.height);
    expect(x).toBe(650);
  });
});

describe("placeCard past the end of an edge", () => {
  const place = (anchor: typeof wideBounds, edge: typeof wideBounds, width: number, height: number) =>
    placeCard({ ...wide, anchor, bounds: wideBounds, width, height, avoid: [anchor, edge] });

  it("goes right of an elbow that reaches further than the node", () => {
    const scheduler = { x: 178, y: 224, width: 168, height: 128 };
    expect(place(scheduler, { x: 346, y: 282, width: 140, height: 218 }, 360, 160).x).toBe(500);
  });

  it("goes left of the incoming edge when the node has no room on its right", () => {
    const iceberg = { x: 1088, y: 368, width: 168, height: 128 };
    expect(place(iceberg, { x: 1032, y: 426, width: 56, height: 12 }, 360, 340).x).toBe(658);
  });
});

describe("placeCard over a label it only partly covers", () => {
  // The Postgres card at 1440: it ends at 444.6, the scheduler's edge label at 446.8.
  const anchor = { x: 181, y: 463, width: 168, height: 128 };
  const input = { ...wide, anchor, bounds: { x: 24, y: 270, width: 1376, height: 345 }, width: 362, height: 166, avoid: [anchor, { x: 349, y: 526, width: 56, height: 1 }, { x: 405, y: 463, width: 168, height: 128 }] };
  const label = { x: 390, y: 316, width: 56.8, height: 40 };

  it("shifts to cover the whole label", () => {
    const { x } = placeCard({ ...input, whole: [label] });
    expect(x + input.width).toBeGreaterThanOrEqual(label.x + label.width);
  });
});
