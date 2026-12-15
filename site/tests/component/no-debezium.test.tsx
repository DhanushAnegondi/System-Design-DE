// The user does not use Debezium and asked not to build on it (2026-11-27): no reader sees the name or its mark.
// The one exception is the URL slug cdc-wal-debezium.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { DEEP_DIVE } from "@/components/page/sources-deep-dive";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";

vi.mock("next/font/google", () => ({ IBM_Plex_Mono: () => ({ className: "plex" }) }));
vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const clean = (text: string) => text.replaceAll("cdc-wal-debezium", "");
const named = (text: string) => clean(text).match(/.{0,40}debezium.{0,40}/gi);

// Loads a page's stage, renders it and clicks through every board.
it.each(Object.keys(arch))("%s: no board names it", { timeout: 20_000 }, async (slug) => {
  const { default: parts } = await import(`../../src/components/stages/${slug}/index.tsx`);
  const { boards, top } = parts(pages.find((p) => p.slug === slug));
  window.history.replaceState(null, "", "/?view=static");
  render(<>{boards ?? top}</>);
  const tabs = screen.getAllByRole("tab");
  expect(tabs.length).toBeGreaterThan(0);
  for (const tab of tabs) {
    fireEvent.click(tab);
    // Markup, not only text: labels, titles and the brand mark count too.
    expect(named(document.body.innerHTML), tab.textContent!).toBeNull();
  }
});

it("no page prose, tooltip, preview or deep dive link names it", () => {
  const content = join(__dirname, "../../src/content");
  const prose = ["concepts", "questions"].flatMap((dir) =>
    readdirSync(join(content, dir)).filter((f) => f.endsWith(".mdx")).map((f) => readFileSync(join(content, dir, f), "utf-8")),
  );
  expect(prose.length).toBeGreaterThan(0);
  // <Cite> renders nothing, so its card ids are not page text.
  for (const text of prose) expect(named(text.replace(/<Cite [^>]*\/>/g, ""))).toBeNull();
  // Node jobs show on hover, focus and tap; card ids never show.
  expect(named(JSON.stringify(arch, (key, value) => (key === "cards" ? undefined : value)))).toBeNull();
  expect(named(Object.values(DEEP_DIVE).flat().map(([, title]) => title).join("\n"))).toBeNull();
});
