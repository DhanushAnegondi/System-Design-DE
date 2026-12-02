// The approved "In production" board, last in the deck of each of these pages.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";

vi.mock("server-only", () => ({}));
afterEach(cleanup);

// Every topic with an architecture; iceberg-one-commit builds its parts without a page and is also covered in production-board.
// The interview method page has no production board (see content/arch/interview-method.ts).
const slugs = Object.keys(arch).filter((slug) => slug !== "interview-method");

describe.each(slugs)("%s", (slug) => {
  it("ends its board deck with this topic's production board, with no provenance line and no link", async () => {
    const { default: parts } = await import(`../../src/components/stages/${slug}/index.tsx`);
    const { boards, top } = parts(pages.find((p) => p.slug === slug));
    window.history.replaceState(null, "", "/?view=static");
    render(<>{boards ?? top}</>);
    // A board may be followed by its own variant after a switch (two-year-backfill); the check is on the one before it.
    const tab = screen.getAllByRole("tab").filter((t) => t.textContent !== "After the switch").at(-1)!;
    expect(tab.textContent).toBe("In production");
    fireEvent.click(tab);
    const panel = document.getElementById(tab.getAttribute("aria-controls")!)!;
    expect(panel.textContent).not.toMatch(/drawn from official docs|not a run/i);
    expect(panel.querySelector("a")).toBeNull();
    for (const node of arch[slug].nodes) expect(panel.textContent, node.id).toContain(node.name);
    const drawn = [...within(panel).getByTestId("board-wide").querySelectorAll("[data-edge-label]")].map((label) => label.textContent);
    expect(drawn).toEqual(arch[slug].edges.flatMap((edge) => edge.label || []));
  });
});
