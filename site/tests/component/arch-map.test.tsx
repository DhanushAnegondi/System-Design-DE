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
