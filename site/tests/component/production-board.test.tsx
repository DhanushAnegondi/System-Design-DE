// The production board (R5, R6): hover, focus or tap a service to read its job; marked as not captured.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProductionBoard } from "@/components/preview/production-board";
import { arch } from "@/content/arch";

vi.mock("server-only", () => ({}));

const topic = arch["iceberg-one-commit"];
const node = (id: string) => topic.nodes.find((n) => n.id === id)!;
afterEach(cleanup);

// The wide and the narrow drawing are both in the DOM (CSS shows one); each has its own detail line.
const wide = () => within(render(<ProductionBoard topic={topic} />).getByTestId("board-wide"));
const button = (board: ReturnType<typeof wide>, id: string) => board.getByRole("button", { name: new RegExp(node(id).name.replace(/[()]/g, "\\$&")) });
const detail = (board: ReturnType<typeof wide>) => board.getByRole("status").textContent;

describe("the production board", () => {
  it("names the scale, with no provenance line, link or source id", () => {
    const { container } = render(<ProductionBoard topic={topic} />);
    expect(container.textContent).not.toMatch(/not captured|not a run|official docs/i);
    expect(screen.getByText(topic.scale!)).toBeTruthy();
    expect(container.querySelector("a")).toBeNull();
    expect(container.textContent).not.toMatch(/--|https?:/);
  });

  it("shows a service's job on hover and on focus, and keeps it after a click", () => {
    const board = wide();
    fireEvent.pointerEnter(button(board, "flink"));
    expect(detail(board)).toContain(node("flink").job);
    fireEvent.pointerLeave(button(board, "flink"));
    expect(detail(board)).not.toContain(node("flink").job);
    fireEvent.focus(button(board, "glue"));
    expect(detail(board)).toContain(node("glue").job);
    fireEvent.blur(button(board, "glue"));
    fireEvent.click(button(board, "s3"));
    fireEvent.pointerLeave(button(board, "s3"));
    expect(detail(board)).toContain(node("s3").job);
    expect(button(board, "s3").getAttribute("aria-pressed")).toBe("true");
    fireEvent.keyDown(button(board, "s3"), { key: "Escape" });
    expect(detail(board)).not.toContain(node("s3").job);
  });

  it("colours every mark at rest and marks only the selected service pressed", () => {
    const { container } = render(<ProductionBoard topic={topic} />);
    expect(container.querySelectorAll('[data-brand="on"]').length).toBeGreaterThanOrEqual(2);
    const board = within(screen.getByTestId("board-wide"));
    fireEvent.click(button(board, "kafka"));
    expect(button(board, "kafka").getAttribute("aria-pressed")).toBe("true");
    expect(button(board, "flink").getAttribute("aria-pressed")).toBe("false");
  });

  it("offers every service in both drawings", () => {
    render(<ProductionBoard topic={topic} />);
    for (const id of ["board-wide", "board-narrow"]) {
      expect(within(screen.getByTestId(id)).getAllByRole("button")).toHaveLength(topic.nodes.length);
    }
  });
});

describe("the Iceberg page", () => {
  it("offers the production board as the last board of its deck", async () => {
    const { default: parts } = await import("@/components/stages/iceberg-one-commit");
    render(<>{parts().boards}</>);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.at(-1)!.textContent).toBe("In production");
    expect(tabs.filter((tab) => tab.textContent === "In production")).toHaveLength(1);
    fireEvent.click(tabs.at(-1)!);
    expect(document.body.textContent).not.toMatch(/drawn from official docs/i);
  });
});
