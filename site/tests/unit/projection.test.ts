// Expected points are worked out by hand from the prototype's camera (Iceberg Table Inside Out.html:154-166):
// scale 1.3 - .32*ex, centre (400, 345), z measured from half the block height. Block height = layer heights
// 44+30+26+26+16 = 142, plus 4 open gaps of 78 * ex, plus the item height 12.
import { describe, expect, it } from "vitest";
import {
  camera,
  dragCamera,
  project,
  shortestAzimuth,
  visibleFaces,
} from "@/components/proto/iceberg/iceberg-block/projection";
import { VIEWS } from "@/components/proto/iceberg/iceberg-block/views";

const at = (view: "3d" | "eye" | "2d", ex: number, point: [number, number, number]) =>
  project(camera({ ...VIEWS[view].camera, ex }), ...point).map((n) => Math.round(n * 100) / 100);

describe("projection", () => {
  it("has the prototype's three cameras", () => {
    expect(VIEWS["3d"].camera).toEqual({ a: 42, e: 28 });
    expect(VIEWS.eye.camera).toEqual({ a: 32, e: 0 });
    expect(VIEWS["2d"].camera).toEqual({ a: 0, e: 0 });
  });

  it("3D, closed: the front right bottom corner", () => {
    // zc 77, scale 1.3. r.p = 120(cos42 - sin42) = 8.8817. u.p = -37.6965 - 41.8662 - 67.9870 = -147.5497, so y = 345 + 191.8147.
    expect(at("3d", 0, [120, -120, 0])).toEqual([411.55, 536.81]);
  });

  it("eye level, open: the same corner", () => {
    // zc 233, scale .98. r.p = 120 cos32 - 120 sin32 = 38.175. u = (0,0,1).
    expect(at("eye", 1, [120, -120, 0])).toEqual([437.41, 573.34]);
  });

  it("2D, closed: x and z only, depth ignored", () => {
    expect(at("2d", 0, [120, -120, 0])).toEqual([556, 445.1]);
    expect(at("2d", 0, [120, 90, 0])).toEqual([556, 445.1]);
    expect(at("2d", 0, [0, 0, 154])).toEqual([400, 244.9]);
  });

  it("shows only the faces turned to the camera", () => {
    const faces = (view: "3d" | "eye" | "2d") => visibleFaces(camera({ ...VIEWS[view].camera, ex: 0 })).map((f) => f.id);
    expect(faces("3d")).toEqual(["top", "+x", "-y"]);
    expect(faces("eye")).toEqual(["+x", "-y"]);
    expect(faces("2d")).toEqual(["-y"]);
  });

  it("turns the short way round", () => {
    expect(shortestAzimuth(350, 0)).toBe(360);
    expect(shortestAzimuth(10, 332)).toBe(-28);
    expect(shortestAzimuth(42, 32)).toBe(32);
  });

  it("drag turns .45 degrees a pixel and keeps elevation between 0 and 75", () => {
    expect(dragCamera({ a: 42, e: 28 }, 100, 40)).toEqual({ a: -3, e: 42 });
    expect(dragCamera({ a: 42, e: 28 }, 0, 1000).e).toBe(75);
    expect(dragCamera({ a: 42, e: 28 }, 0, -1000).e).toBe(0);
  });
});
