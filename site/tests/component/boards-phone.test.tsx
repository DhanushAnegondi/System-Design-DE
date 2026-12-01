// At 390 a stacked panel is drawn at most about 340px wide, so a wider viewBox shrinks its text below 10px.
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Board } from "@/components/boards";
import { loadViews } from "@/components/page/concept-data";
import { buildIcebergBoards } from "@/components/stages/iceberg-one-commit/boards";
import { loadTraces } from "@/lib/trace/load";

vi.mock("server-only", () => ({}));
afterEach(cleanup);

const trace = loadTraces().find((t) => t.id === "concept-commit-overwrite")!;
const boards = buildIcebergBoards(trace, loadViews(trace));

it.each(["rows", "architecture", "overwrite", "ecosystem"])("board %s stacks panels no wider than a phone, losing no file or row", (id) => {
  const { container } = render(<>{boards.find((b) => b.id === id)!.content}</>);
  const panels = [...container.querySelectorAll(".sd-board-stacked > div > svg:not(.sd-board-mobileWire)")];
  expect(panels.length).toBeGreaterThan(1);
  for (const svg of panels) expect(Number(svg.getAttribute("viewBox")!.split(" ")[2])).toBeLessThanOrEqual(342);
  const words = (selector: string) =>
    [...container.querySelectorAll(selector)].map((t) => t.textContent!).join(" ");
  const phone = words(".sd-board-stacked text");
  const facts = words(".sd-board-wide text").match(/ord_\d+|[0-9a-f]{8}(?=\.\.)|\d{4}-\d{2}-\d{2}|snap-\d+|0000\d-[0-9a-f]{8}|\d+(?:,\d{3})*/g)!;
  expect(facts.length).toBeGreaterThan(5);
  for (const fact of facts) expect(phone).toContain(fact);
});

it("anchors a stacked arrow label so it ends left of the shaft, however long it is", () => {
  const { container } = render(
    <Board title="t" description="d" footnote="m"
      panels={[{ id: "a", label: "a", x: 0, y: 0, width: 300, height: 40, content: null, nextLabel: "Apply the same rule again" }]} />,
  );
  const text = container.querySelector(".sd-board-mobileWire text")!;
  // The thread starts at its leftmost point.
  const shaft = Number(container.querySelector(".sd-board-mobileWire [data-thread]")!.getAttribute("d")!.slice(1).split(" ")[0]);
  expect(text.getAttribute("text-anchor")).toBe("end");
  expect(Number(text.getAttribute("x"))).toBeLessThan(shaft - 9); // 9 = half the arrowhead
});
