import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { Lesson } from "@/components/page/lesson";
import { IcebergBlock } from "@/components/proto/iceberg/iceberg-block";
import { Walkthrough as PipelineWalkthrough } from "@/components/stages/idempotent-hourly-orders-load/walkthrough";
import { PlayerProvider, useStep } from "@/player/provider";
import type { Trace } from "@/player/types";
import fixture from "../fixtures/lab/c9.json";

const trace = fixture.trace as unknown as Trace;

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const walk = { label: "Commit walkthrough", empty: "The table does not exist yet." };

const mount = () =>
  render(
    <Lesson trace={trace} walk={walk} stage={<IcebergBlock views={fixture.views} />}>
      <h1>Title</h1>
    </Lesson>,
  );
const button = (name: string) => screen.getByRole("button", { name });
const live = () => document.querySelector("[data-step-title]")!.closest("[aria-live]")!;

describe("Lesson", () => {
  it("starts before the first step, with the block closed", () => {
    mount();
    expect(live().textContent).toContain("Before the first step");
    expect(screen.getByRole("group", { name: /^Iceberg table/ }).dataset.open).toBe("false");
  });

  it("names the walkthrough and its empty state as the page says", () => {
    render(
      <Lesson trace={trace} walk={{ label: "Other walkthrough", empty: "No load has run yet." }} stage={null}>
        <h1>Title</h1>
      </Lesson>,
    );
    expect(screen.getByRole("region", { name: "Other walkthrough" })).toBeDefined();
    expect(live().textContent).toContain("No load has run yet.");
    expect(live().textContent).not.toContain("table");
  });

  it("shows the current step's title and caption in one live region, and opens the block", async () => {
    mount();
    await userEvent.click(button("next"));
    expect(live().getAttribute("aria-live")).toBe("polite");
    expect(document.querySelector("[data-step-title]")!.textContent).toBe(trace.steps[0].title);
    expect(live().textContent).toContain(trace.steps[0].caption);
    expect(screen.getByRole("group", { name: /^Iceberg table/ }).dataset.open).toBe("true");
  });

  it("has the step controls and the phase list of the same player", async () => {
    mount();
    await userEvent.click(button("Read"));
    expect(document.querySelector("[data-step-title]")!.textContent).toBe("Read one day");
    expect(screen.getByRole("group", { name: "Step controls" }).textContent).toContain(`step 10 of ${trace.steps.length}`);
  });

  it("puts the stage first, then the phases, then a bar with the step controls and the sentence under them", () => {
    mount();
    const order = [
      document.querySelector("[data-walkthrough-stage]")!,
      screen.getByRole("list", { name: "Phases" }),
      screen.getByRole("group", { name: "Step controls" }),
      live(),
    ];
    const follows = order.slice(1).map((el, i) => order[i].compareDocumentPosition(el));
    expect(follows).toEqual(Array(3).fill(Node.DOCUMENT_POSITION_FOLLOWING));
    // The bar that sticks to the bottom of a phone holds the controls and the sentence, and nothing of the stage.
    const bar = document.querySelector("[data-stage-bar]")!;
    expect([...order.map((el) => bar.contains(el))]).toEqual([false, false, true, true]);
  });

  it("lays the question page's walkthrough out the same way: drawing, phases, then one stuck bar", () => {
    render(
      <PlayerProvider id="cp" trace={trace}>
        <PipelineWalkthrough diagram={<p>drawing</p>} />
      </PlayerProvider>,
    );
    const bar = document.querySelector("[data-stage-bar]")!;
    const order = [screen.getByText("drawing"), screen.getByRole("list", { name: "Phases" }), screen.getByRole("group", { name: "Step controls" }), live()];
    const follows = order.slice(1).map((el, i) => order[i].compareDocumentPosition(el));
    expect(follows).toEqual(Array(3).fill(Node.DOCUMENT_POSITION_FOLLOWING));
    expect(order.map((el) => bar.contains(el))).toEqual([false, false, true, true]);
    expect(live().textContent).toContain("Nothing has been loaded yet.");
  });

  it("renders the stage it is given, inside the same player", async () => {
    function Probe() {
      return <p data-testid="probe">{useStep()?.title ?? "none"}</p>;
    }
    render(
      <Lesson trace={trace} walk={walk} stage={<Probe />}>
        <h1>Title</h1>
      </Lesson>,
    );
    expect(screen.queryByRole("group", { name: /^Iceberg table/ })).toBeNull();
    await userEvent.click(button("next"));
    expect(screen.getByTestId("probe").textContent).toBe(trace.steps[0].title);
  });
});
