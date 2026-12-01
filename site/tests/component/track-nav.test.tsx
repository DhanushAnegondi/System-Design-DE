import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TrackNav } from "@/components/page/track-nav";
vi.mock("@/content/registry", () => ({ pages: [
  { slug: "a", title: "First", kind: "concept", track: "storage" },
  { slug: "b", title: "Second", kind: "question", track: "ingestion" },
  { slug: "c", title: "Third", kind: "concept", track: "quality" },
] }));
afterEach(cleanup);
it("links adjacent built pages across tracks in curriculum order", () => {
  render(<TrackNav slug="b" />);
  expect(screen.getAllByRole("link").map(a => a.textContent)).toEqual(["First", "Third"]);
});
it("has a single link at either end and none for an unknown page", () => {
  render(<TrackNav slug="a" />);
  expect(screen.getAllByRole("link").map(a => a.textContent)).toEqual(["Second"]);
  cleanup();
  render(<TrackNav slug="c" />);
  expect(screen.getAllByRole("link").map(a => a.textContent)).toEqual(["Second"]);
  cleanup();
  expect(render(<TrackNav slug="unknown" />).container.innerHTML).toBe("");
});
