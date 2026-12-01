// The per-topic routes and their templates (P0b W3, P0c).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { TopicPage, topicRoute } from "@/components/page/topic-page";
import { pages } from "@/content/registry";
import { pagePath, routeOf } from "@/lib/register";
import { loadTraces } from "@/lib/trace/load";

vi.mock("server-only", () => ({}));
// The player has its own suite; here only what the template puts around it matters.
vi.mock("@/components/page/lesson", () => ({ Lesson: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
afterEach(cleanup);

const concept = pages.find((p) => p.slug === "iceberg-one-commit")!;
const question = pages.find((p) => p.slug === "idempotent-hourly-orders-load")!;
const shared = question.cards.find((id) => concept.cards.includes(id))!;

type Text = Parameters<typeof TopicPage>[0]["Text"];
const Text: Text = ({ components }) => {
  const Cite = components!.Cite as (p: { id: string }) => ReactNode;
  return (
    <p>
      A claim.
      <Cite id={shared} />
    </p>
  );
};
const draw = (entry: typeof concept) =>
  render(<TopicPage entry={entry} Text={Text} parts={{ trace: loadTraces()[0], walk: { label: "walk", empty: "empty" }, top: <p>top</p>, note: <p>the note</p> }} />);

describe("the topic routes", () => {
  // The page files are read, not imported: vitest has no MDX loader.
  const routes = ["concepts", "questions"].flatMap((kind) => {
    const dir = join(process.cwd(), "src/app", kind);
    return existsSync(dir) ? readdirSync(dir).map((slug) => `/${kind}/${slug}/`) : [];
  });

  it("has one page file for each registry page, at its own URL, and no other", () => {
    expect(routes.sort()).toEqual(pages.map(pagePath).sort());
  });

  it("imports only its own topic's stage and text, so no page ships another's client code", () => {
    for (const p of pages) {
      const source = readFileSync(join(process.cwd(), "src/app", pagePath(p), "page.tsx"), "utf-8");
      const topicImports = [...source.matchAll(/"(@\/(?:components\/stages|content)\/[^"]+)"/g)].map((m) => m[1]);
      expect(topicImports).toEqual([`@/components/stages/${p.slug}`, `@/content/${routeOf(p.kind)}/${p.slug}.mdx`]);
      expect(source).toContain(`topicRoute("${p.slug}"`);
      expect(existsSync(join(process.cwd(), `src/content/${routeOf(p.kind)}/${p.slug}.mdx`))).toBe(true);
    }
  });

  it.each([concept, question])("shows no citation, evidence pill or source address on the $kind page", (entry) => {
    const { container } = draw(entry);
    expect(container.querySelector('a[href^="#src-"]')).toBeNull();
    expect(container.textContent).not.toMatch(/evidence|https?:/);
    const outside = [...container.querySelectorAll('a[href^="http"]')].filter((el) => !el.closest("[data-section='sources'] details"));
    expect(outside).toEqual([]);
    expect(container.querySelector("[data-section='sources'] details summary")!.textContent).toBe("Deep dive");
  });

  // The concept is on content/made-pages.txt; the question left it on 2026-12-01 (item 7, page-check W13).
  it.each([
    [concept, ["How this was made", "Deep dive"]],
    [question, ["Deep dive"]],
  ] as const)("gives a page a contents list of its own sections (%#)", (entry, names) => {
    draw(entry);
    const list = within(screen.getByRole("navigation", { name: "Contents" })).getAllByRole("button");
    expect(list.map((b) => b.textContent)).toEqual(names);
  });

  // Short titles read by hand from src/generated/curriculum.json: the crumb never repeats the h1.
  it.each([
    [concept, "One Iceberg commit"],
    [question, "Hourly orders load"],
  ] as const)("puts the Breadcrumb first in the title header, ending on the short title %1$s", (entry, short) => {
    draw(entry);
    const header = screen.getByRole("heading", { level: 1 }).closest("header")!;
    const crumbs = within(header).getByRole("navigation", { name: "Breadcrumb" });
    expect(header.firstElementChild).toBe(crumbs);
    expect(within(crumbs).getByText(short).getAttribute("aria-current")).toBe("page");
    expect(within(crumbs).queryByText(entry.title)).toBeNull();
  });

  it("puts a question's note before Deep dive, with its meta line; a concept names its type", () => {
    const { container } = draw(question);
    const sources = container.querySelector("[data-section='sources']")!;
    expect(screen.getByText("the note").compareDocumentPosition(sources) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "How this was made" })).toBeNull();
    // One sentence, not a row of four badges.
    const { prompt_type, pattern, format, minutes } = question as Extract<typeof question, { kind: "question" }>;
    const line = `Type: ${prompt_type}. Pattern: ${pattern}. Format: ${format}, ${minutes} minutes.`;
    expect(screen.getByText(line).tagName).toBe("P");
    cleanup();
    draw(concept);
    expect(screen.getByText("Type: concept.").closest("[data-section]")!.getAttribute("data-section")).toBe("head");
  });

  // A page that is in no list yet still needs its Deep dive links.
  DEEP_DIVE["a-new-page"] = DEEP_DIVE[concept.slug];
  // W13, U4: only content/made-pages.txt has the section. Hand-read from git: the 39 pages built before batch 13,
  // less idempotent-hourly-orders-load (dropped 2026-12-01, item 7).
  const listed = readFileSync(join(process.cwd(), "..", "content/made-pages.txt"), "utf-8").split(/\s+/).filter(Boolean);

  it("lists the pages that have How this was made today, each a real page", () => {
    expect(listed).toHaveLength(38);
    expect(listed.filter((slug) => !pages.some((p) => p.slug === slug))).toEqual([]);
  });

  it.each([concept, question])("shows no How this was made on a new $kind page", (entry) => {
    draw({ ...entry, slug: "a-new-page" });
    const list = within(screen.getByRole("navigation", { name: "Contents" })).getAllByRole("button");
    expect(list.map((b) => b.textContent)).toEqual(["Deep dive"]);
    expect(screen.queryByRole("heading", { name: "How this was made" })).toBeNull();
  });

  it("draws a new question page with no trace, and asks one of a page with How this was made", () => {
    const parts = { walk: { label: "walk", empty: "empty" } };
    render(<TopicPage entry={{ ...question, slug: "a-new-page" }} Text={Text} parts={parts} />);
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
    expect(() => render(<TopicPage entry={concept} Text={Text} parts={parts} />)).toThrow(/"How this was made" needs a trace/);
    expect(() => render(<TopicPage entry={{ ...concept, slug: "a-new-page" }} Text={Text} parts={parts} />)).toThrow(/needs walk and a trace/);
  });

  it("puts the one meta line of a question, with its time box, in the title block (SP-1, PA-1)", () => {
    draw(question);
    const lines = screen.getAllByText(/^Type: /);
    expect(lines.map((p) => p.closest("[data-section]")?.getAttribute("data-section"))).toEqual(["prompt"]);
  });

  it.each(["walkthrough", "troubleshooting"] as const)("draws a %s page on the question template and names its kind", (kind) => {
    draw({ ...question, kind } as typeof concept);
    // A troubleshooting entry with minutes (the fixture has them) also states its time box (PA-1).
    const meta = kind === "troubleshooting" ? `Type: troubleshooting. Format: Incident walk-through, ${(question as { minutes: number }).minutes} minutes.` : `Type: ${kind}.`;
    expect(screen.getByText(meta).tagName).toBe("P");
    expect(pagePath({ ...question, kind } as typeof concept)).toBe(`/questions/${question.slug}/`);
  });

  it("names the jump list of an incident page for what each section does, and skips a section it has no name for", () => {
    const Sections: Text = () => (
      <>
        <section data-section="req" />
        <section data-section="transform" />
        <section data-section="resilience" />
        <section data-section="scale" />
      </>
    );
    const entry = { ...question, kind: "troubleshooting", slug: "a-new-page" } as typeof concept;
    render(<TopicPage entry={entry} Text={Sections} parts={{ trace: loadTraces()[0], walk: { label: "walk", empty: "empty" }, top: <p>top</p> }} />);
    const list = within(screen.getByRole("navigation", { name: "Contents" })).getAllByRole("button");
    expect(list.map((b) => b.textContent)).toEqual(["Hold first", "Repair and prove", "Stop it recurring", "Deep dive"]);
  });
});

describe("tab title", () => {
  it("names a question by its menu title, not its whole prompt", () => {
    const ad = pages.find((p) => p.slug === "ad-click-aggregation")!;
    expect(ad.title.length).toBeGreaterThan(100); // the prompt, the h1
    expect(topicRoute("ad-click-aggregation", () => null, () => ({})).metadata.title).toBe("Ad click aggregation");
    expect(topicRoute("iceberg-one-commit", () => null, () => ({})).metadata.title).toBe("One Iceberg commit");
  });
});
