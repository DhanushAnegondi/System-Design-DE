// The index (R4): one topic list per curriculum track, built topics as links with a preview card on hover,
// focus or first tap; planned topics quiet.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { pages } from "@/content/registry";
import curriculum from "@/generated/curriculum.json";
import { pagePath } from "@/lib/register";

// The prefetch choice is not in the DOM next/link draws.
vi.mock("next/link", () => ({
  default: ({ prefetch, ...rest }: ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...rest} />,
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

const plain = (text: string) => text.replaceAll("`", "");
const built = new Set(pages.map((p) => p.slug));
const page = (slug: string) => pages.find((p) => p.slug === slug)!;
const link = (slug: string) => screen.getByRole("link", { name: new RegExp(`^${plain(page(slug).title).slice(0, 20)}`) });
const preview = () => screen.queryAllByTestId("preview").map((card) => card.getAttribute("data-topic"));
const touch = (coarse: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({ matches: coarse && query.includes("hover: none"), addEventListener() {}, removeEventListener() {} }));
// The preview's code is fetched after the list renders, so the first card of a run arrives a moment late.
const fetched = () => act(async () => void (await import("@/components/preview/preview-card")));
/** False when the click's navigation was stopped. */
const click = (el: Element) => fireEvent.click(el);

describe("the entry point", () => {
  // Curriculum order: sections as listed, then each section's topics; the first one that is built.
  const first = () => {
    const slug = curriculum.sections.flatMap((s) => curriculum.topics.filter((t) => t.track === s.id)).find((t) => built.has(t.slug))!.slug;
    return page(slug);
  };
  const named = (slug: string) => curriculum.topics.find((t) => t.slug === slug)!.title;
  const mark = (hrefs: string[]) => localStorage.setItem("sdde.visited", JSON.stringify(hrefs));

  it("has one primary button, Start from zero, linking to the first built topic", () => {
    localStorage.clear();
    render(<Home />);
    const start = screen.getByRole("link", { name: "Start from zero" });
    expect(start.getAttribute("href")).toBe(pagePath(first()));
    expect(start.className).toContain("bg-primary");
  });

  it("reads Continue with the last visited topic once one is stored", () => {
    const other = pages.find((p) => p.slug !== first().slug)!;
    mark([pagePath(first()), pagePath(other)]);
    render(<Home />);
    const go = screen.getByRole("link", { name: `Continue with ${plain(other.title)}` });
    expect(go.getAttribute("href")).toBe(pagePath(other));
    expect(screen.queryByRole("link", { name: "Start from zero" })).toBeNull();
    localStorage.clear();
  });

  it("names a question by its curriculum title, not its whole prompt", () => {
    const q = pages.find((p) => p.kind === "question")!;
    mark([pagePath(q)]);
    render(<Home />);
    const go = screen.getByRole("link", { name: `Continue with ${plain(named(q.slug))}` });
    expect(go.textContent!.length).toBeLessThan(60);
    localStorage.clear();
  });

  it("has the second path, Prepare for an interview, linking to the interview method", () => {
    render(<Home />);
    const go = screen.getByRole("link", { name: "Prepare for an interview" });
    expect(go.getAttribute("href")).toBe(pagePath(page("interview-method")));
    expect(go.className).not.toContain("bg-primary");
  });

  it("counts topics, walkthroughs and practice questions from the built pages", () => {
    render(<Home />);
    const stat = (label: string) => {
      const term = [...document.querySelectorAll("dt")].find((dt) => dt.textContent === label)!;
      return Number(term.nextElementSibling!.querySelector("data")!.getAttribute("value"));
    };
    expect(stat("topics")).toBe(pages.length);
    expect(stat("walkthroughs")).toBe(pages.filter((p) => p.components.includes("C3")).length);
    // Every page ends in a practice section of a few questions.
    expect(stat("practice questions")).toBeGreaterThan(pages.length * 3);
  });
});

describe("the course map", () => {
  // Both compositions are in the DOM; CSS shows one per width.
  const maps = () => [...document.querySelectorAll<HTMLElement>("figure.course-map")];
  const tracks = ["ingestion", "streaming", "storage", "modeling", "quality", "platform"];

  it("draws the tracks in the order data flows, each linking to its section with its topic count", () => {
    render(<Home />);
    const both = maps();
    expect(both.map((m) => m.dataset.map)).toEqual(["strip", "wide"]);
    expect(both).toHaveLength(2);
    for (const map of both) {
      expect([...map.querySelectorAll("[data-node]")].map((n) => n.getAttribute("data-node"))).toEqual(["sources", "ingestion", "streaming", "storage", "modeling", "serving", "quality", "platform"]);
      // The ends of the flow are not tracks: drawn, not linked.
      expect([...map.querySelectorAll("a[data-node]")].map((a) => a.getAttribute("data-node"))).toEqual(tracks);
      for (const track of tracks) {
        const node = map.querySelector<HTMLAnchorElement>(`a[data-node="${track}"]`)!;
        const count = curriculum.topics.filter((t) => t.track === track && built.has(t.slug)).length;
        expect(node.getAttribute("href")).toBe(`#section-${track}`);
        expect(document.getElementById(`section-${track}`), track).not.toBeNull();
        expect(node.textContent).toMatch(new RegExp(`${count}( topics)?$`));
      }
    }
  });

  it("has no arrowheads and one travelling packet per composition (P6, DS 6.1)", () => {
    render(<Home />);
    const both = maps();
    expect(both).toHaveLength(2);
    for (const map of both) {
      expect(map.querySelector("[marker-end], marker")).toBeNull();
      expect(map.querySelectorAll("[data-map-packet]")).toHaveLength(1);
    }
  });
});

describe("the index", () => {
  it("lists each built page once, under its track, as a link with no prefetch", () => {
    render(<Home />);
    // The topic list's links: not the hero's two paths, not the course map's anchors.
    const listed = () => screen.getAllByRole("link").filter((a) => a.closest("main > div") && !a.getAttribute("href")!.startsWith("#"));
    expect(listed().map((a) => a.getAttribute("href")).sort()).toEqual(pages.map(pagePath).sort());
    for (const section of curriculum.sections) {
      const mine = curriculum.topics.filter((t) => t.track === section.id && built.has(t.slug));
      const list = screen.queryByRole("list", { name: `Built: ${section.title}` });
      expect(list ? within(list).getAllByRole("link").map((a) => a.getAttribute("href")) : []).toEqual(mine.map((t) => pagePath(page(t.slug))));
    }
    // The static export has no segment file a prefetch asks for.
    const routes = screen.getAllByRole("link").filter((a) => !a.getAttribute("href")!.startsWith("#"));
    expect(routes.length).toBeGreaterThan(pages.length);
    for (const a of routes) expect(a.getAttribute("data-prefetch")).toBe("false");
  });

  it("has the anchor each page's breadcrumb track links to (/#section-<track>)", () => {
    render(<Home />);
    const tracks = [...new Set(curriculum.topics.filter((t) => built.has(t.slug)).map((t) => t.track))];
    // Every track has a built page today (read by hand from content/curriculum.yaml).
    expect(tracks.sort()).toEqual(["ingestion", "method", "modeling", "patterns", "platform", "quality", "questions", "storage", "streaming"]);
    for (const track of tracks) expect(document.getElementById(`section-${track}`), track).not.toBeNull();
  });

  it("has the 9 tracks in order, each listing its planned topics and no table", () => {
    render(<Home />);
    const headings = [...document.querySelectorAll("h2, h3")].map((h) => h.textContent);
    const titles = curriculum.sections.map((s) => s.title);
    expect(headings.filter((h) => titles.includes(h!))).toEqual(titles);
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBeLessThanOrEqual(7);
    expect(screen.queryByRole("table")).toBeNull();
    for (const section of curriculum.sections) {
      const planned = curriculum.topics.filter((t) => t.track === section.id && !built.has(t.slug));
      const list = screen.queryByRole("list", { name: `Planned: ${section.title}` });
      const items = list ? within(list).getAllByRole("listitem") : [];
      expect(items.map((li) => li.textContent)).toEqual(planned.map((t) => plain(t.title)));
    }
  });

  it("folds only a long planned list, so Patterns does not stretch the page", () => {
    render(<Home />);
    const built = new Set<string>(pages.map((page) => page.slug));
    let lists = 0;
    let expected = 0;
    for (const section of curriculum.sections) {
      const planned = curriculum.topics.filter((t) => t.track === section.id && !built.has(t.slug)).length;
      if (planned > 0) expected += 1;
      const list = screen.queryByRole("list", { name: `Planned: ${section.title}` });
      if (!list) continue;
      lists += 1;
      const fold = list.closest("details");
      if (planned <= 15) expect(fold, section.title).toBeNull();
      else {
        expect(fold?.open, section.title).toBe(false);
        expect(fold?.querySelector("summary")?.textContent).toBe(`${planned} planned topics`);
      }
    }
    // Every section with an unbuilt topic shows its list, and no other does (0 once the curriculum is built).
    expect(lists).toBe(expected);
  });

  it("previews the topic under the pointer or the focus", async () => {
    touch(false);
    render(<Home />);
    fireEvent.pointerOver(link("cdc-wal-debezium"), { pointerType: "mouse" });
    fireEvent.pointerEnter(link("cdc-wal-debezium"), { pointerType: "mouse" });
    await fetched();
    expect(preview()).toEqual(["cdc-wal-debezium"]);
    act(() => link("errors-and-replay").focus());
    expect(preview()).toEqual(["errors-and-replay"]);
    expect(click(link("errors-and-replay")), "a mouse click follows the link").toBe(true);
  });

  it("on touch, previews at the first tap and follows the link at the second", async () => {
    touch(true);
    render(<Home />);
    expect(preview()).toEqual([]);
    const row = link("cdc-wal-debezium");
    // A tap focuses the link before it clicks; that must not count as the first tap.
    act(() => row.focus());
    expect(click(row), "first tap stays").toBe(false);
    await fetched();
    expect(preview()).toEqual(["cdc-wal-debezium"]);
    expect(click(row), "second tap opens").toBe(true);
    expect(click(link("errors-and-replay")), "another topic previews first").toBe(false);
    expect(preview()).toEqual(["errors-and-replay"]);
  });
});
