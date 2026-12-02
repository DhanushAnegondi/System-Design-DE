import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";
import C16Page from "@/app/kit/c16/page";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { PlayerProvider, usePlayer } from "@/player/provider";
import type { Trace } from "@/player/types";
import fixture from "../fixtures/lab/c16.json";

const concept = fixture.concept as unknown as Trace;
const question = fixture.question as unknown as Trace;

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

let player: ReturnType<typeof usePlayer>;
function Probe() {
  const value = usePlayer();
  useEffect(() => {
    player = value;
  });
  return null;
}
const mount = (trace: Trace) =>
  render(
    <PlayerProvider id="t" trace={trace}>
      <Probe />
      <PhaseList />
    </PlayerProvider>,
  );

const buttons = (root = document.body) => within(within(root).getByRole("list")).getAllByRole("button");
const states = (root?: HTMLElement) => buttons(root).map((b) => b.dataset.state);
const current = () => buttons().map((b) => b.getAttribute("aria-current"));
const phase = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });
const status = () => screen.getByRole("status").textContent;

describe("PhaseList", () => {
  it("lists the trace's phases in order, with none current before the first step", () => {
    mount(question);
    expect(screen.getByRole("list").tagName).toBe("OL");
    expect(buttons().map((b) => b.textContent)).toEqual(["Initial loads", "Rerun", "Backfill"]);
    expect(current()).toEqual([null, null, null]);
    expect(states()).toEqual(["pending", "pending", "pending"]);
    expect(status()).toBe("");
  });

  it("clicking a phase seeks to its first step, forwards and back, and pauses", async () => {
    mount(question);
    await userEvent.click(phase("Backfill"));
    expect([player.index, player.status]).toEqual([11, "paused"]);
    await userEvent.click(phase("Rerun"));
    expect(player.index).toBe(8);
    await userEvent.click(phase("Initial loads"));
    expect(player.index).toBe(0);
    // Again from inside the phase: back to its first step.
    act(() => player.seek(3));
    await userEvent.click(phase("Initial loads"));
    expect(player.index).toBe(0);
  });

  it("marks only the current step's phase with aria-current, and follows the player", () => {
    mount(question);
    act(() => player.seek(7));
    expect(current()).toEqual(["step", null, null]);
    expect(states()).toEqual(["on", "pending", "pending"]);
    act(() => player.seek(8));
    expect(current()).toEqual([null, "step", null]);
    expect(states()).toEqual(["done", "on", "pending"]);
    act(() => player.reset());
    expect(current()).toEqual([null, null, null]);
  });

  it("calls a phase done only when all its steps are behind, however the list is ordered", () => {
    mount(concept);
    // commit holds step 0 and steps 4 to 6; write holds 1 to 3.
    act(() => player.seek(2));
    expect(states()).toEqual(["on", "pending", "empty", "pending", "empty", "empty"]);
    act(() => player.seek(7));
    expect(states()).toEqual(["done", "done", "empty", "on", "empty", "empty"]);
  });

  it("a phase with no step in the trace is aria-disabled, says so and does not seek", async () => {
    mount(concept);
    act(() => player.seek(5));
    for (const name of ["Read", "Overwrite", "Expire"]) {
      const b = phase(name);
      expect(b.getAttribute("aria-disabled")).toBe("true");
      expect(b.textContent).toBe(`${name}, no steps in this run`);
      // Positioned, or the absolute sr-only text escapes the scroll box and the page scrolls sideways at 390.
      expect(b.className.split(/\s+/)).toContain("relative");
      await userEvent.click(b);
      expect(player.index).toBe(5);
    }
    expect(phase("Write").hasAttribute("aria-disabled")).toBe(false);
  });

  it("an empty phase dims its label and marker, never the button with its focus ring", () => {
    mount(concept);
    const b = phase("Read");
    const list = b.className.split(/\s+/);
    expect(list.filter((c) => /(^|:)opacity-/.test(c))).toEqual([]);
    expect(list).toContain("text-muted-foreground/35");
    expect(b.querySelector("[aria-hidden]")!.className.split(/\s+/)).toContain("border-edge/35");
  });

  it("the status line is a live region with the step count and the step's caption", () => {
    mount(question);
    act(() => player.seek(8));
    expect(status()).toBe(`step 9 of 14: ${question.steps[8].caption}`);
  });

  // 02 C16: on = filled --ink, done = --muted, pending = --edge. Uncoloured, the base style draws --lo.
  it("colours each bullet by state", () => {
    mount(question);
    act(() => player.seek(8));
    const dots = buttons().map((b) => b.querySelector("[aria-hidden]")!.className.split(/\s+/));
    expect(dots[0]).toContain("border-muted-foreground");
    expect(dots[1]).toEqual(expect.arrayContaining(["border-ink", "bg-ink"]));
    expect(dots[2]).toContain("border-edge");
    expect(dots[2]).not.toContain("bg-ink");
  });

  it("a phase is reachable and pressed from the keyboard", async () => {
    mount(question);
    await userEvent.tab();
    await userEvent.tab();
    expect(document.activeElement).toBe(phase("Rerun"));
    await userEvent.keyboard("{Enter}");
    expect(player.index).toBe(8);
  });
});

describe("/kit/c16/", () => {
  it("opens both rails in the load parity state, as c16.expect.md says, and they seek apart", async () => {
    const { container } = render(<C16Page />);
    await act(async () => {});
    expect(container.querySelector('[data-parity-state="load"]')).not.toBeNull();
    const rail = (name: string) => screen.getByRole("region", { name });
    const [a, b] = [rail("concept-commit"), rail("question-loads")];
    expect(states(a)).toEqual(["done", "on", "empty", "pending", "empty", "empty"]);
    expect(states(b)).toEqual(["done", "done", "on"]);
    await userEvent.click(within(a).getByRole("button", { name: "Time travel" }));
    expect(states(a)).toEqual(["done", "done", "empty", "on", "empty", "empty"]);
    expect(states(b)).toEqual(["done", "done", "on"]);
    expect(within(a).getByRole("status").textContent).toBe(`step 8 of 8: ${concept.steps[7].caption}`);
  });
});
