// R1: the "Deep dive" panel, against the real registry and cards.
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DeepDive } from "@/components/page/sources-list";
import { pages } from "@/content/registry";
import { loadCards } from "@/lib/sources/load";

vi.mock("server-only", () => ({}));

afterEach(cleanup);

const cards = loadCards();

describe("DeepDive", () => {
  it.each(pages)("$slug: a closed panel with 1 to 10 links to this page's own cards", (page) => {
    const { container } = render(<DeepDive slug={page.slug} />);
    const details = container.querySelector("details")!;
    expect(details.open).toBe(false);
    expect(details.querySelector("summary")!.textContent).toBe("Deep dive");
    const links = [...details.querySelectorAll("a")];
    expect(links.length).toBeGreaterThan(0);
    expect(links.length).toBeLessThanOrEqual(10);
    const own = page.cards.map((id) => cards.find((c) => c.id === id)!.url);
    for (const a of links) {
      expect(own).toContain(a.getAttribute("href"));
      expect(a.textContent).not.toMatch(/https?:|\.html|\.md\b|www\./);
      expect(a.textContent!.length).toBeGreaterThan(8);
    }
    expect(new Set(links.map((a) => a.getAttribute("href"))).size).toBe(links.length);
    expect(new Set(links.map((a) => a.textContent)).size).toBe(links.length);
  });

  it("shows titles only: no address, version or fetched date, and no Sources heading", () => {
    const { container } = render(<DeepDive slug="iceberg-one-commit" />);
    expect(container.textContent).not.toMatch(/https?:|fetched|version \d|Sources/);
  });

  it("throws for a page with no chosen links, which fails the build", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<DeepDive slug="no-such-page" />)).toThrow("no-such-page");
  });
});
