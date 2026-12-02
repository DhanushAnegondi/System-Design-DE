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

  it("has one primary button, Start with the first built topic, linking to it", () => {
    localStorage.clear();
    render(<Home />);
    const start = screen.getByRole("link", { name: `Start with ${plain(first().title)}` });
    expect(start.getAttribute("href")).toBe(pagePath(first()));
    expect(start.className).toContain("bg-primary");
  });

  it("reads Continue with the last visited topic once one is stored", () => {
    const other = pages.find((p) => p.slug !== first().slug)!;
    mark([pagePath(first()), pagePath(other)]);
    render(<Home />);
    const go = screen.getByRole("link", { name: `Continue with ${plain(other.title)}` });
    expect(go.getAttribute("href")).toBe(pagePath(other));
    expect(screen.queryByRole("link", { name: /^Start with/ })).toBeNull();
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

  it("states the topic count from the built list", () => {
    render(<Home />);
    expect(screen.getByText(new RegExp(`: ${pages.length} topics, each with a stepper\.$`))).toBeTruthy();
  });
});

describe("the index", () => {
  it("lists each built page once, under its track, as a link with no prefetch", () => {
    render(<Home />);
    expect(screen.getAllByRole("link").filter((a) => !a.textContent!.startsWith("Start with")).map((a) => a.getAttribute("href")).sort()).toEqual(pages.map(pagePath).sort());
    for (const section of curriculum.sections) {
      const mine = curriculum.topics.filter((t) => t.track === section.id && built.has(t.slug));
      const list = screen.queryByRole("list", { name: `Built: ${section.title}` });
      expect(list ? within(list).getAllByRole("link").map((a) => a.getAttribute("href")) : []).toEqual(mine.map((t) => pagePath(page(t.slug))));
    }
    // The static export has no segment file a prefetch asks for.
    for (const a of screen.getAllByRole("link")) expect(a.getAttribute("data-prefetch")).toBe("false");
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

  it("previews the topic under the pointer or the focus", () => {
    touch(false);
    render(<Home />);
    fireEvent.pointerEnter(link("cdc-wal-debezium"), { pointerType: "mouse" });
    expect(preview()).toEqual(["cdc-wal-debezium"]);
    act(() => link("errors-and-replay").focus());
    expect(preview()).toEqual(["errors-and-replay"]);
    expect(click(link("errors-and-replay")), "a mouse click follows the link").toBe(true);
  });

  it("on touch, previews at the first tap and follows the link at the second", () => {
    touch(true);
    render(<Home />);
    expect(preview()).toEqual([]);
    const row = link("cdc-wal-debezium");
    // A tap focuses the link before it clicks; that must not count as the first tap.
    act(() => row.focus());
    expect(click(row), "first tap stays").toBe(false);
    expect(preview()).toEqual(["cdc-wal-debezium"]);
    expect(click(row), "second tap opens").toBe(true);
    expect(click(link("errors-and-replay")), "another topic previews first").toBe(false);
    expect(preview()).toEqual(["errors-and-replay"]);
  });
});
