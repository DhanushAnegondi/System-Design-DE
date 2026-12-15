// The header capsule's Patterns item and the /patterns hub (curriculum v3, T5).
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Patterns from "@/app/patterns/page";
import { SiteMenu } from "@/components/page/site-menu";
import { pages } from "@/content/registry";
import { pagePath } from "@/lib/register";
import curriculum from "@/generated/curriculum.json";

vi.mock("next/link", () => ({ default: ({ prefetch, ...rest }: ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...rest} /> }));
vi.mock("next/navigation", () => ({ usePathname: () => "/patterns/" }));

afterEach(cleanup);

const topics: { track: string; slug: string; title: string; promise: string; group?: string }[] = curriculum.topics;
const patterns = topics.filter((t) => t.track === "patterns");
const families = [...new Set(patterns.map((t) => t.group!))];
const built = new Map<string, string>(pages.map((page) => [page.slug, pagePath(page)]));

describe("patterns", () => {
  it("has a header item in the section capsule, marked current on the hub", () => {
    render(<SiteMenu sections={[]} pages={[]} />);
    const link = within(within(screen.getByRole("banner")).getByRole("navigation", { name: "Sections" })).getByRole("link", { name: "Patterns" });
    expect(link.getAttribute("href")).toBe("/patterns/");
    expect(link.getAttribute("aria-current")).toBe("page");
  });

  it("lists every family, each pattern with its problem, marked planned and unlinked, none folded", () => {
    const { container } = render(<Patterns />);
    expect([...container.querySelectorAll("h2, h3")].map((h) => h.textContent).filter((h) => families.includes(h!))).toEqual(families);
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBeLessThanOrEqual(7);
    expect(families.length).toBeGreaterThan(1);
    expect(container.querySelector("details")).toBeNull();
    for (const t of patterns.filter((p) => !built.has(p.slug))) {
      const item = within(screen.getByRole("list", { name: `Planned: ${t.group}` })).getByText(t.title).closest("li")!;
      expect(item.textContent).toContain("Planned");
      expect(item.textContent?.toLowerCase()).toContain(t.promise.toLowerCase());
      expect(item.querySelector("a")).toBeNull();
      expect(item.querySelector("svg")).not.toBeNull();
    }
  });

  it("links the patterns a built page already teaches, with its preview; unbuilt ones stay planned", async () => {
    render(<Patterns />);
    // Every built pattern page is linked, and every link is a built page.
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href")!);
    for (const t of patterns.filter((p) => built.has(p.slug))) expect(hrefs).toContain(built.get(t.slug));
    for (const href of hrefs) expect([...built.values()]).toContain(href);
    fireEvent.pointerEnter(screen.getAllByRole("link")[0], { pointerType: "mouse" });
    expect((await screen.findByTestId("preview", {}, { timeout: 10_000 })).getAttribute("data-topic")).toBe(hrefs[0].split("/").at(-2));
    expect(built.get("small-files-and-compaction")).toBe("/concepts/small-files-and-compaction/");
    expect(hrefs).toContain("/concepts/small-files-and-compaction/");
    // Unbuilt patterns staying planned and unlinked is the test above.
  });
});
