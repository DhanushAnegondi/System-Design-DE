import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Board } from "@/components/boards";
import { stateBoard } from "@/components/stages/circuit-breaker/boards";
import { keyBoards } from "@/components/stages/idempotency-keys/boards";
import { methodBoards } from "@/components/stages/interview-method/boards";
import { MethodFlow } from "@/components/stages/modeling-method/flow";

/** How far each control point of a cubic sits to one side of the line joining its ends, signed, in px. */
function sides(d: string) {
  const [x1, y1, ax, ay, bx, by, x2, y2] = d.match(/-?[\d.]+/g)!.map(Number);
  const chord = Math.hypot(x2 - x1, y2 - y1);
  return [[ax, ay], [bx, by]].map(([x, y]) => ((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)) / chord);
}

// A connector is smooth when it is one cubic that leaves its chord: never a ruled line.
function expectThreads(paths: Element[]) {
  expect(paths.length).toBeGreaterThan(0);
  for (const path of paths) {
    const d = path.getAttribute("d") ?? "";
    expect(d).toMatch(/^M[-\d. ]+C[-\d. ]+$/);
    expect(Math.max(...sides(d).map(Math.abs)), d).toBeGreaterThan(1);
  }
}

describe("curved threads on static boards", () => {
  it("joins the eight steps with curves, wide and phone, including the turn", () => {
    const { container } = render(<MethodFlow />);
    const paths = [...container.querySelectorAll("path")];
    expect(paths).toHaveLength(14);
    expectThreads(paths);
    // Wide: the six joins inside a row leave a box sideways (first control point level with the start); the turn drops.
    const wide = [...container.querySelectorAll(".method-wide path")].map((p) => p.getAttribute("d")!.match(/-?[\d.]+/g)!.map(Number));
    expect(wide.map((n) => (n[1] === n[3] ? "side" : "down"))).toEqual(["side", "side", "side", "down", "side", "side", "side"]);
  });

  it("joins ports that line up with one slight arc, and turns the head along the end tangent", () => {
    const { container } = render(
      <Board title="t" description="d" footnote="m"
        panels={[{ id: "a", label: "a", x: 0, y: 0, width: 300, height: 40, content: null, nextLabel: "next" }]}
        wires={[{ id: "level", points: [[300, 100], [400, 100]] }, { id: "plumb", points: [[50, 216], [50, 120]] }]} />,
    );
    const d = [...container.querySelectorAll("[data-thread]")].map((p) => p.getAttribute("d"));
    expect(d).toEqual(["M300 100C350 108 350 108 400 100", "M50 216C58 168 58 168 50 120", "M128 1C131 19 131 19 128 37"]);
    expect(container.querySelector("polyline")).toBeNull();
    // Small solid heads in the wire's colour, no outline.
    const heads = [...container.querySelectorAll("[data-head]")];
    expect(heads.map((h) => h.getAttribute("transform"))).toContain("translate(50 120) rotate(-99.5)");
    expect(heads).toHaveLength(3);
    for (const h of heads) expect([h.getAttribute("fill"), h.getAttribute("stroke")]).toEqual(["var(--s-wire)", null]);
  });

  it("draws the circuit breaker's four moves as single arcs, no S wave", () => {
    const { container } = render(<>{stateBoard.content}</>);
    const paths = [...container.querySelectorAll(".sd-board-wide [data-thread]")];
    expect(paths).toHaveLength(4);
    expectThreads(paths);
    for (const path of paths) {
      const [a, b] = sides(path.getAttribute("d")!);
      expect(a * b, path.getAttribute("d")!).toBeGreaterThan(0);
    }
  });

  it.each([...keyBoards, ...methodBoards].filter((b) => b.id !== "budget").map((b) => [b.id, b.content]))(
    "draws board %s with threads, wide and phone",
    (_, content) => {
      const { container } = render(<>{content}</>);
      expect(container.querySelector("polyline")).toBeNull();
      expectThreads([...container.querySelectorAll(".sd-board-wide [data-thread]")]);
      expectThreads([...container.querySelectorAll(".sd-board-mobileWire [data-thread]")]);
    },
  );
});
