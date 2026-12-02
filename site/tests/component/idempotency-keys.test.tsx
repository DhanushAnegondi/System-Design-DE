// P09 page parts: boards and walkthrough against values worked out by hand from the first four orders.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import parts from "@/components/stages/idempotency-keys";
import { StepControls } from "@/components/proto/controls/step-controls";
import { pages } from "@/content/registry";
import { PlayerProvider } from "@/player/provider";

vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const page = () => parts();

describe("idempotency keys", () => {
  it("is registered as a pattern concept page", () => {
    expect(pages.find((p) => p.slug === "idempotency-keys")?.kind).toBe("concept");
  });

  it("shows the double payment without a key and the refused send with one", () => {
    render(<>{page().boards}</>);
    const panel = () => document.getElementById(screen.getByRole("tab", { selected: true }).getAttribute("aria-controls")!)!.textContent!;
    expect(panel()).toContain("Stored: 321 points");
    expect(panel()).toContain("Earned: 286 points");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "With a key" })));
    expect(panel()).toContain("cus_014: 286 points");
    act(() => void fireEvent.click(screen.getByRole("tab", { name: "At the same time" })));
    expect(panel()).toContain("wait_event: transactionid");
    // Read column by column: what sender A did, then how many rows sender B inserted.
    expect(panel()).toContain("commitrollbackB inserts0 rows1 row");
  });

  it("walks six states with the controls: the retry adds no row, the twin waits then is refused", () => {
    const { trace, stage } = page();
    const { container } = render(
      <PlayerProvider id="p09" trace={trace}>
        <StepControls playerId="p09" />
        {stage}
      </PlayerProvider>,
    );
    const rows = () => [...container.querySelectorAll("[data-row]")].map((r) => r.textContent);
    const sent = () => {
      const g = container.querySelector("[data-send]");
      return g && [g.getAttribute("data-send"), ...[...g.querySelectorAll("text")].map((t) => t.textContent)];
    };
    // The step on screen is read after jumping through each Next press to its end.
    const seen = [[rows(), sent()]];
    // Only the lost reply is not from the run: the label shows on that step alone, and keeps its room on the others.
    const label = () => !container.querySelector("[data-simulated]")!.parentElement!.classList.contains("invisible");
    const labels = [label()];
    for (let i = 0; i < 5; i++) {
      fireEvent.click(screen.getByRole("button", { name: "next" }));
      seen.push([rows(), sent()]);
      labels.push(label());
    }
    const one = "order-points:ord_4801251";
    const two = "order-points:ord_480235";
    const three = "order-points:ord_480326";
    const four = "order-points:ord_4804251";
    const k2 = "order-points:ord_4802";
    const k4 = "order-points:ord_4804";
    expect(seen).toEqual([
      [[one], null],
      [[one, two], ["inserted", k2, "35"]],
      [[one, two], ["no reply", k2, "35"]],
      [[one, two], ["refused", k2, "35"]],
      [[one, two, three, `${four}open`], ["waiting", k4, "251"]],
      [[one, two, three, four], ["refused", k4, "251"]],
    ]);
    expect(labels).toEqual([false, false, true, false, false, false]);
  });
});
