// The header's section capsule: a few groups of curriculum sections, one current, following the URL and the scroll.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NAV, SectionNav } from "@/components/nav/section-nav";
import curriculum from "@/generated/curriculum.json";

// As next/link does, onNavigate runs on an ordinary click only (the real browser check is e2e/section-nav).
vi.mock("next/link", () => ({ default: ({ prefetch, onNavigate, ...rest }: ComponentProps<"a"> & { prefetch?: boolean; onNavigate?: () => void }) => <a data-prefetch={String(prefetch)} onClick={onNavigate} {...rest} /> }));
let path = "/";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

// One built page in every curriculum section, as the header receives them.
const sections = curriculum.sections.map((s) => ({ id: s.id, title: s.title, topics: [{ slug: s.id, title: s.title, href: `/concepts/${s.id}/` }] }));

const draw = () => render(<SectionNav sections={sections} />);
const items = () => within(screen.getByRole("navigation", { name: "Sections" })).getAllByRole("link");
const current = () => items().filter((a) => a.hasAttribute("aria-current")).map((a) => a.textContent);

beforeEach(() => {
  path = "/";
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

// The home page's sections, each at a viewport top we choose; jsdom has no layout.
function home(tops: Record<string, number>) {
  const main = document.body.appendChild(document.createElement("main"));
  for (const { id } of curriculum.sections) {
    const section = main.appendChild(document.createElement("section"));
    section.id = `section-${id}`;
    section.getBoundingClientRect = () => ({ top: tops[id] ?? 5000 }) as DOMRect;
  }
}
const scroll = () =>
  act(async () => {
    fireEvent.scroll(window);
    await new Promise((done) => requestAnimationFrame(done));
  });

describe("the section capsule", () => {
  it("shows four items, each leading to a home section or the patterns hub", () => {
    draw();
    expect(items().map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Learn", "/#section-storage"],
      ["Modeling", "/#section-modeling"],
      ["Interview", "/#section-method"],
      ["Patterns", "/patterns/"],
    ]);
  });

  it("puts every curriculum section in exactly one item", () => {
    const grouped = NAV.flatMap((n) => n.sections);
    expect(curriculum.sections.length).toBeGreaterThan(0);
    expect([...grouped].sort()).toEqual(curriculum.sections.map((s) => s.id).sort());
  });

  it("marks the group of the page being read, whatever the trailing slash", () => {
    for (const item of NAV) {
      for (const id of item.sections) {
        path = `/concepts/${id}`;
        draw();
        expect(current(), id).toEqual([item.label]);
        cleanup();
      }
    }
  });

  it("marks the hub as the current page, and nothing on a page outside the curriculum", () => {
    path = "/patterns/";
    draw();
    expect(screen.getByRole("link", { name: "Patterns" }).getAttribute("aria-current")).toBe("page");
    cleanup();
    path = "/colophon/";
    draw();
    expect(current()).toEqual([]);
  });

  it("follows the scroll on the home page", async () => {
    const tops: Record<string, number> = { storage: 20 };
    home(tops);
    draw();
    await scroll();
    expect(current()).toEqual(["Learn"]);
    Object.assign(tops, { storage: -900, ingestion: -500, modeling: 10 });
    await scroll();
    expect(current()).toEqual(["Modeling"]);
    Object.assign(tops, { modeling: -400, streaming: -100 });
    await scroll();
    expect(current()).toEqual(["Learn"]);
    Object.assign(tops, { streaming: -900, quality: -800, platform: -700, method: 30 });
    await scroll();
    expect(current()).toEqual(["Interview"]);
  });

  it("moves to a chosen item at once, even when the page cannot scroll further", async () => {
    home({ storage: 20 });
    draw();
    fireEvent.click(screen.getByRole("link", { name: "Interview" }));
    expect(current()).toEqual(["Interview"]);
  });
});
