// SI-2: dashes mean "not live" elsewhere, so a scheduled call on a production board has its own mark.
import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { ArchMap } from "@/components/preview/arch-map";
import { arch } from "@/content/arch";

it.each([false, true])("draws a scheduled call solid with one ring at its start, narrow=%s", (narrow) => {
  const topic = arch["iceberg-one-commit"];
  const scheduled = topic.edges.filter((e) => e.kind === "schedule").length;
  const { container } = render(<ArchMap topic={topic} narrow={narrow} />);
  expect(scheduled).toBeGreaterThan(0);
  expect(container.querySelectorAll("[stroke-dasharray]")).toHaveLength(0);
  expect(container.querySelectorAll("circle[data-schedule]")).toHaveLength(scheduled);
});

// Open item 3: the hover plate of a node button painted over the last 20 px of every wire into it, heads included.
// jsdom paints nothing, so this pins the cause: the wires are the topmost layer and let the pointer through to the buttons.
it.each([false, true])("keeps every wire and arrowhead above a node's hover plate, narrow=%s", (narrow) => {
  const topic = arch["query-engines-over-the-lake"];
  const { container } = render(<ArchMap topic={topic} narrow={narrow} node={() => ({})} />);
  const wires = container.querySelector("svg")!;
  const buttons = [...container.querySelectorAll("button")];
  expect(buttons).toHaveLength(topic.nodes.length);
  expect(wires.querySelectorAll("[data-head]")).toHaveLength(topic.edges.length);
  expect(buttons.every((b) => b.className.includes("hover:bg-accent-tint"))).toBe(true);
  expect(wires.getAttribute("class")).toMatch(/\bz-10\b/);
  expect(wires.getAttribute("class")).toMatch(/\bpointer-events-none\b/);
  expect(buttons.some((b) => /\bz-\d+\b/.test(b.className))).toBe(false);
  // The wires' z-index must not reach out and sit over the site's own sticky bars.
  expect(container.firstElementChild!.className).toMatch(/\bisolate\b/);
});
