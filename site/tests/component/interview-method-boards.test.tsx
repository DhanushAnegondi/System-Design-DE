// The method page's numbers and steps as the reader sees them. Expected values are worked by hand from the stated assumptions.
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { Lesson } from "@/components/page/lesson";
import parts from "@/components/stages/interview-method";
import { methodBoards } from "@/components/stages/interview-method/boards";
import { trace } from "@/components/stages/interview-method/scenes";
import { MethodStage } from "@/components/stages/interview-method/stage";

vi.mock("next/font/google", () => ({ IBM_Plex_Mono: () => ({ className: "plex" }) }));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

/** The wide drawing of one board, as words in drawing order (tables run column by column). */
function words(id: string) {
  const { container } = render(<>{methodBoards.find((b) => b.id === id)!.content}</>);
  const text = [...container.querySelectorAll(".sd-board-wide text")].map((t) => t.textContent).join(" | ");
  cleanup();
  return text;
}

it("prints the sizing figures and the alert budget on the boards", () => {
  // 400 x 30 fridges; one reading each 10 s; an hour offline is 30 x 360 readings.
  expect(words("paths")).toContain("12,000 fridges | 1,200 readings a second");
  expect(words("late")).toContain("10,800 buffered readings");
  expect(words("budget")).toContain("send reading | queue and read | warm for 3 readings | notify | spare | Seconds | 10 | 10 | 30 | 20 | 50");
});

it("prints each sizing row with its value", () => {
  const Sizing = parts().components!.Sizing as () => React.JSX.Element;
  const { container } = render(<Sizing />);
  expect([...container.querySelectorAll("dl > div")].map((row) => [row.querySelector("dt")!.firstChild!.textContent, row.querySelector("dd")!.textContent])).toEqual([
    ["fridges", "12,000"],
    ["readings a second", "1,200"],
    ["readings a day", "103,680,000"],
    ["raw a day", "20.7 GB"],
    ["raw kept", "15.1 TB"],
  ]);
});

it("draws the six steps and reaches each in order, then the budget part by part", async () => {
  render(
    <Lesson trace={trace} walk={{ label: "Method", empty: "Ready" }} stage={<MethodStage />}>
      <h1>Method</h1>
    </Lesson>,
  );
  const all = (selector: string) => [...document.querySelectorAll(selector)].map((e) => e.textContent);
  expect(all("[data-step] > text:first-of-type")).toEqual(["1 Needs", "2 Flow", "3 Model", "4 Storage", "5 Quality", "6 Failure"]);
  const next = () => userEvent.click(screen.getByRole("button", { name: /^next$/i }));
  const now: (string | null)[] = [];
  for (let step = 1; step <= 8; step++) {
    await next();
    now.push(document.querySelector("[data-now]")?.getAttribute("data-step") ?? null);
  }
  expect(now).toEqual(["Needs", "Flow", "Model", "Storage", "Quality", "Failure", null, "Flow"]);
  for (const [part, seconds] of [["send reading", 10], ["queue and read", 10], ["warm for 3 readings", 30], ["notify", 20], ["spare", 50]] as const) {
    expect(screen.getByText(new RegExp(`^${part}:\\s+${seconds} s$`))).toBeTruthy();
  }
});
