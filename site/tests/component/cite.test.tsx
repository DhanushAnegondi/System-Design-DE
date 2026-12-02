// R1: a citation is checked at build time and shows nothing on the page.
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Cite } from "@/components/page/cite";
import { pages } from "@/content/registry";

vi.mock("server-only", () => ({}));

afterEach(cleanup);

const [first, second] = pages[0].cards;

describe("Cite", () => {
  it("renders nothing for one card or several: no number, link or card", () => {
    const { container } = render(
      <p>
        <Cite id={first} />
        <Cite id={`${second} ${first}`} />
      </p>,
    );
    expect(container.innerHTML).toBe("<p></p>");
  });

  it("still throws for an id with no card, also among several, which fails the build", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Cite id="iceberg--no-such-card" />)).toThrow("iceberg--no-such-card");
    expect(() => render(<Cite id={`${first} iceberg--no-such-card`} />)).toThrow("iceberg--no-such-card");
  });
});
