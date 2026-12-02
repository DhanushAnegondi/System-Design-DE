import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import C15Page from "@/app/kit/c15/page";
import { Chip, tableReadout } from "@/components/proto/readouts/chip";
import { ReadoutLine } from "@/components/proto/readouts/readout-line";
import { scan } from "@/player/reduce";
import type { Trace } from "@/player/types";
import fixture from "../fixtures/lab/c15.json";

const trace = fixture as unknown as Trace;
const states = scan(trace).map((s) => s.state);
const data = (root: ParentNode = document) => [...root.querySelectorAll("data")].map((d) => d.value);

afterEach(cleanup);

describe("tableReadout", () => {
  // Hand-derived in c15.expect.md.
  it("counts from the folded state, before and after the commit", () => {
    expect(tableReadout(states[1], "db.orders")).toEqual({ metadata: "v0", snapshot: null, dataFiles: 1, records: 0 });
    expect(tableReadout(states[5], "db.orders")).toEqual({
      metadata: "v1",
      snapshot: "1673…7993",
      dataFiles: 1,
      records: 155,
    });
  });

  it("does not count an unreferenced data file", () => {
    const [path, file] = Object.entries(states[5].files).find(([, f]) => f.kind === "data")!;
    const files = { ...states[5].files, [path]: { ...file, op: "unreference" as const } };
    expect(tableReadout({ ...states[5], files }, "db.orders").dataFiles).toBe(0);
  });
});

describe("Chip and ReadoutLine", () => {
  it("puts the value inside <data value>, with the label outside it", () => {
    const { container } = render(<Chip label="metadata" value="v2" />);
    expect(data()).toEqual(["v2"]);
    expect(container.querySelector("data")!.textContent).toBe("v2");
    expect(container.textContent).toBe("metadata v2");
  });

  it("keeps a number's raw value in <data value>", () => {
    render(<Chip label="records" value={1550} />);
    expect(data()).toEqual(["1550"]);
  });

  it("a summary line joins its parts, each value in <data>, singular for one", () => {
    const { container } = render(
      <ReadoutLine parts={[{ value: 1, unit: "data file" }, { value: 155, unit: "record" }]} />,
    );
    expect(data()).toEqual(["1", "155"]);
    // NumberFlow renders its own <style> next to each number.
    container.querySelectorAll("style").forEach((s) => s.remove());
    expect(container.querySelector("p")!.textContent?.trim()).toBe("1 data file · 155 records");
  });

  it("a caption pairs a name with its state", () => {
    const { container } = render(<ReadoutLine name="db.orders" parts={[{ label: "metadata", value: "v1" }]} />);
    expect(container.querySelector("em")!.textContent).toBe("db.orders");
    expect(data()).toEqual(["v1"]);
  });
});

describe("/kit/c15/", () => {
  it("shows the chips parity state computed from the fixture at its last step", () => {
    const { container } = render(<C15Page />);
    const root = container.querySelector('[data-parity-state="chips"]')!;
    const chips = screen.getByRole("list", { name: "db.orders" });
    expect(data(chips)).toEqual(["v1", "1673…7993", "1", "155"]);
    expect(data(root).length).toBeGreaterThan(data(chips).length);
  });
});
