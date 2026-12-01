import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { Lesson } from "@/components/page/lesson";
import { kafkaBoards } from "@/components/stages/kafka-partitions-offsets-groups/boards";
import { trace } from "@/components/stages/kafka-partitions-offsets-groups/scenes";

vi.mock("next/font/google", () => ({ IBM_Plex_Mono: () => ({ className: "plex" }) }));

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

/** The wide drawing of one board, as words. */
function words(id: string) {
  const board = kafkaBoards.find((b) => b.id === id)!;
  const { container } = render(<>{board.content}</>);
  const text = [...container.querySelectorAll(".sd-board-wide text")].map((t) => t.textContent).join(" | ");
  cleanup();
  return text;
}

it("has the five boards in reading order", () => {
  expect(kafkaBoards.map((b) => b.id)).toEqual(["architecture", "partitions", "rebalance", "commit-order", "connected"]);
});

it("puts all nine captured orders with their key, partition and offset in the partitions board", () => {
  const text = words("partitions");
  // Hand-copied from the run: partition | offset | order | customer | amount.
  for (const row of ["0 | 0 | ord_4801 | cus_014 | 251.09", "1 | 1 | ord_4804 | cus_007 | 251.09", "2 | 2 | ord_4809 | cus_006 | 237.51"]) {
    for (const cell of row.split(" | ")) expect(text).toContain(cell);
  }
  for (let n = 4801; n <= 4809; n++) expect(text).toContain(`ord_${n}`);
  expect(text).toContain("murmur2_random");
});

it("shows who owns what before and after the rebalance, with the offsets the broker kept", () => {
  const board = kafkaBoards.find((b) => b.id === "rebalance")!;
  const { container } = render(<>{board.content}</>);
  const rows = (panel: string) =>
    [...container.querySelectorAll(`.sd-board-stacked svg[aria-label="${panel}"] [data-row]`)].map((r) => r.getAttribute("data-row"));
  expect(rows("Before consumer A stops")).toEqual(["0 A 1", "1 A 1", "2 B 1"]);
  expect(rows("After the rebalance")).toEqual(["0 B 1", "1 B 1", "2 B 1"]);
  expect(container.textContent).toContain("6000");
});

it("contrasts the two commit orders with the captured counts", () => {
  const text = words("commit-order");
  expect(text).toMatch(/processed twice/);
  expect(text).toMatch(/never processed/);
  expect(text).toContain("10 attempts, 9 orders");
  expect(text).toContain("8 attempts, 8 orders");
  expect(text).toContain("B processes ord_4805");
  expect(text.match(/end lag 0, 0, 0/g)).toHaveLength(2);
});

it("names every connected system, with no disclaimer", () => {
  const text = words("connected");
  for (const name of ["Postgres", "log capture service", "Amazon MSK", "sink connector"]) expect(text).toContain(name);
  expect(text).not.toMatch(/not run|captured/i);
});

it("opens on the interactive view and keeps the boards in the document, hidden", async () => {
  render(
    <Lesson trace={trace} walk={{ label: "Kafka", empty: "Ready" }} stage={<p>drawing</p>} boards={<p>the boards</p>}>
      <h1>Kafka</h1>
    </Lesson>,
  );
  expect(screen.getByRole("radio", { name: "Interactive" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByText("drawing").closest("[hidden]")).toBeNull();
  expect(screen.getByText("the boards").closest("[hidden]")).not.toBeNull();
  // The checks of the built page read the walkthrough from the static HTML.
  expect(document.querySelector('[data-section="walk"] [data-walkthrough-stage]')).not.toBeNull();
  await userEvent.click(screen.getByRole("radio", { name: "Static" }));
  expect(screen.getByText("the boards").closest("[hidden]")).toBeNull();
  expect(screen.getByText("drawing").closest("[hidden]")).not.toBeNull();
  await userEvent.click(screen.getByRole("radio", { name: "Interactive" }));
  const walk = screen.getByRole("region", { name: "Kafka" });
  expect(within(walk).getByRole("button", { name: /^next$/i })).toBeTruthy();
});
