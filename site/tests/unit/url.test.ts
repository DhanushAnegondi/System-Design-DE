import { describe, expect, it } from "vitest";
import { parseHash, writeHash } from "@/player/url";

describe("parseHash", () => {
  it.each<[string, number | null]>([
    ["#qp=4", 4],
    ["qp=0", 0],
    ["#cp=1&qp=4&load=naive", 4],
    ["#qp=99", 9], // 10 steps: clamps to the last
    ["#cp=4", null],
    ["", null],
    ["#qp", null], // a plain anchor that equals the id
    ["#section-2", null],
    ["#qp=", null],
    ["#qp=abc", null],
    ["#qp=1.5", null],
    ["#qp=-3", null],
    ["#qp=4x", null],
  ])("%s -> %s", (hash, index) => {
    expect(parseHash(hash, "qp", 10)).toBe(index);
  });
});

describe("writeHash", () => {
  it.each<[string, number, string]>([
    ["", 4, "#qp=4"],
    ["#qp=1", 4, "#qp=4"],
    ["#cp=3&qp=1&load=naive", 0, "#cp=3&load=naive&qp=0"],
    ["#intro", 2, "#qp=2"],
    ["#intro", -1, "#intro"], // nothing of ours to remove: the anchor stays
    ["#qp=4", -1, ""],
    ["#qp=4&load=naive", -1, "#load=naive"],
  ])("%s at %s -> %s", (hash, index, written) => {
    expect(writeHash(hash, "qp", index)).toBe(written);
  });
});
