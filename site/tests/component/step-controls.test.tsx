import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import Ajv2020 from "ajv/dist/2020";
import { afterEach, describe, expect, it, vi } from "vitest";
import C3Page from "@/app/kit/c3/page";
import { StepControls } from "@/components/proto/controls/step-controls";
import { PlayerProvider, usePlayer } from "@/player/provider";
import { scan } from "@/player/reduce";
import type { Trace } from "@/player/types";
import fixture from "../fixtures/lab/c3.json";

const trace = fixture as unknown as Trace;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

function Probe() {
  const { status, index, speed } = usePlayer();
  return <output>{`${status} ${index} ${speed}`}</output>;
}

function setup(showSpeed?: boolean) {
  render(
    <PlayerProvider id="c3" trace={trace}>
      <StepControls playerId="c3-stage" showSpeed={showSpeed} />
      <Probe />
    </PlayerProvider>,
  );
}

const player = () => screen.getByRole("status").textContent;
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const off = (name: string) => button(name).getAttribute("aria-disabled") === "true";
const labels = () => screen.getAllByRole("button").map((b) => b.textContent);
const tick = (times: number) => {
  // One timer per step: each tick schedules the next one.
  for (let i = 0; i < times; i++) act(() => void vi.runOnlyPendingTimers());
};

describe("fixture c3", () => {
  it("is a valid trace whose steps fold to its final state", () => {
    const schema = JSON.parse(readFileSync(resolve(__dirname, "../../../schema/trace.schema.json"), "utf8"));
    const validate = new Ajv2020({ allErrors: true }).compile(schema);
    expect(validate(fixture) ? [] : validate.errors).toEqual([]);
    expect(scan(trace).at(-1)?.state).toEqual(trace.final);
  });
});

describe("StepControls", () => {
  it("draws reset, back, play, next and speed, each with a visible text label, all controlling the stage", () => {
    setup();
    expect(labels()).toEqual(["reset", "back", "play", "next", "1×"]);
    for (const name of ["reset", "back", "play", "next", "Speed 1×"]) {
      expect(button(name).getAttribute("aria-controls"), name).toBe("c3-stage");
      expect(button(name).dataset.variant, name).toBe("pill");
    }
    expect(screen.getByText("step 0 of 3").getAttribute("aria-live")).toBe("off");
  });

  it("at idle disables back only, and keeps it focusable", () => {
    setup();
    expect([off("reset"), off("back"), off("play"), off("next")]).toEqual([false, true, false, false]);
    expect(button("back").hasAttribute("disabled")).toBe(false);
    click("back");
    expect(player()).toBe("idle -1 1");
  });

  it("each button dispatches its player event", () => {
    setup();
    click("next"); // NEXT animates one step; a SEEK would land paused
    expect(player()).toBe("stepping 0 1");
    click("play");
    expect(player()).toBe("playing 0 1");
    click("next");
    expect(player()).toBe("playing 1 1");
    click("pause");
    expect(player()).toBe("paused 1 1");
    click("back");
    expect(player()).toBe("paused 0 1");
    expect(screen.getByText("step 1 of 3")).toBeTruthy();
    click("Speed 1×");
    expect(player()).toBe("paused 0 2");
    expect(button("Speed 2×").textContent).toBe("2×");
    click("Speed 2×");
    expect(player()).toBe("paused 0 1");
    click("reset");
    expect(player()).toBe("idle -1 1");
  });

  it("while playing swaps the label to pause, with no aria-pressed and no accent fill (D-21)", () => {
    setup();
    click("play");
    expect(player()).toBe("playing 0 1");
    expect(labels()).toEqual(["reset", "back", "pause", "next", "1×"]);
    expect(button("pause").hasAttribute("aria-pressed")).toBe(false);
    expect(button("pause").dataset.variant).toBe("pill");
    expect(button("pause").querySelector("path")?.getAttribute("d")).toBe("M4 2v8M8 2v8");
    click("pause");
    expect(button("play").querySelector("path")?.getAttribute("d")).toBe("M3.5 2.2v7.6l6-3.8z");
  });

  it("disables next on the last step, and when ended offers replay from the first step", () => {
    vi.useFakeTimers();
    setup();
    click("play");
    tick(3);
    expect(player()).toBe("ended 2 1");
    expect(labels()).toEqual(["reset", "back", "replay", "next", "1×"]);
    expect([off("back"), off("next")]).toEqual([false, true]);
    click("replay");
    expect(player()).toBe("playing 0 1");

    click("next");
    click("next");
    click("pause"); // paused on the last step by hand
    expect(player()).toBe("paused 2 1");
    expect(off("next")).toBe(true);
    click("replay");
    expect(player()).toBe("playing 0 1");
  });

  it("offers one-press replay when next reaches the last step, during its animation and after", () => {
    vi.useFakeTimers();
    setup();
    for (let i = 0; i < 3; i++) click("next");
    expect(player()).toBe("stepping 2 1");
    click("replay");
    expect(player()).toBe("playing 0 1");

    click("pause");
    click("next");
    click("next");
    tick(1);
    expect(player()).toBe("paused 2 1");
    click("replay");
    expect(player()).toBe("playing 0 1");
  });

  it("hides the speed pill when showSpeed is false", () => {
    setup(false);
    expect(labels()).toEqual(["reset", "back", "play", "next"]);
  });
});

describe("/kit/c3/", () => {
  const region = () => screen.getByRole("region", { name: "orders ingestion simulator" });
  const stage = () => document.getElementById("c3-stage");

  it("starts idle, drives the stage and takes the player keys inside the region", () => {
    render(<C3Page />);
    expect(region().dataset.parityState).toBe("idle");
    expect(button("play").getAttribute("aria-controls")).toBe("c3-stage");
    expect(stage()?.getAttribute("aria-live")).toBe("polite");

    fireEvent.keyDown(button("play"), { key: "ArrowRight" });
    expect(stage()?.textContent).toBe(`step 1 of 3: ${trace.steps[0].caption}`);
    fireEvent.keyDown(region(), { key: "k" });
    expect(region().dataset.parityState).toBe("playing");
    fireEvent.keyDown(region(), { key: "2" });
    expect(button("Speed 2×")).toBeTruthy();
    fireEvent.keyDown(region(), { key: "Home" });
    expect(region().dataset.parityState).toBe("idle");
  });

  it.each<[string, () => void]>([
    ["End", () => void fireEvent.keyDown(region(), { key: "End" })],
    ["a seek by deep link", () => {}],
  ])("%s keeps the last caption and offers one-press replay", (name, reach) => {
    if (name !== "End") window.history.replaceState(null, "", "/kit/c3/#c3=2");
    render(<C3Page />);
    reach();
    // The count is for assistive tech only: the visible one is in the controls.
    expect(stage()?.textContent).toBe(`step 3 of 3: ${trace.steps[2].caption}`);
    expect(stage()?.querySelector(".sr-only")?.textContent).toBe("step 3 of 3: ");
    expect(stage()?.getAttribute("aria-atomic")).toBe("true");
    click("replay");
    expect(region().dataset.parityState).toBe("playing");
    expect(stage()?.textContent).toBe(`step 1 of 3: ${trace.steps[0].caption}`);
  });

  it("?state=playing plays, and replays at the end so the pill stays pause", () => {
    vi.useFakeTimers();
    window.history.replaceState(null, "", "/kit/c3/?state=playing");
    render(<C3Page />);
    expect(region().dataset.parityState).toBe("playing");
    tick(7);
    expect(region().dataset.parityState).toBe("playing");
    expect(button("pause")).toBeTruthy();
  });
});
