// @vitest-environment jsdom
// Rows that come from generated or simulated data, outside a stage, carry the one data label (playbook SC-7).
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Consume } from "@/components/stages/cdc-wal-debezium/data";
import { Recovery } from "@/components/stages/circuit-breaker/data";
import { errorBoards } from "@/components/stages/errors-and-replay/boards";

afterEach(cleanup);

describe("simulated label", () => {
  it.each(["retry", "dlq", "replay"])("is on the errors board %s, which shows generated records", (id) => {
    const { container } = render(<>{errorBoards.find((b) => b.id === id)!.content}</>);
    expect(container.textContent).toContain("simulated");
  });

  it("is on the circuit breaker recovery table", () => {
    expect(render(<Recovery />).container.querySelector("[data-simulated]")).not.toBeNull();
  });

  it("is on the CDC zero-rows result", () => {
    expect(render(<Consume />).container.querySelector("[data-simulated]")).not.toBeNull();
  });
});
