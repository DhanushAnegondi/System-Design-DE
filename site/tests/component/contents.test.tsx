// T-1: the contents list is read from the page's own data-section blocks.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Contents } from "@/components/page/contents";

afterEach(cleanup);

const draw = () =>
  render(
    <main>
      <header data-section="head">title</header>
      <Contents />
      <section data-section="need">
        <h2>Old heading</h2>
      </section>
      <h2>Size the commits</h2>
      <div data-section="size">table</div>
      <section data-section="practice">
        <h2>Practice</h2>
      </section>
      <div data-section="size">a second one</div>
    </main>,
  );
const names = () => within(screen.getByRole("navigation", { name: "Contents" })).getAllByRole("button");

describe("Contents", () => {
  it("lists each section once, in page order, by its fixed name, without the title block", () => {
    draw();
    expect(names().map((b) => b.textContent)).toEqual(["Why it exists", "Sizing", "Practice"]);
  });

  it("goes to the labelled walkthrough around a stage, so its controls are in view", () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolled.push(this);
    });
    render(
      <main>
        <section aria-label="commit">
          <h2>Before the first step</h2>
          <div data-section="walk">stage</div>
        </section>
        <Contents />
      </main>,
    );
    fireEvent.click(names()[0]);
    expect(scrolled).toEqual([screen.getByRole("region", { name: "commit" })]);
  });

  it("scrolls to the section and focuses it, or to the heading above a section with none of its own", () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolled.push(this);
    });
    const { container } = draw();
    const hash = window.location.hash;
    fireEvent.click(names()[2]);
    fireEvent.click(names()[1]);
    const practice = container.querySelector('[data-section="practice"]')!;
    const sizeHeading = screen.getByText("Size the commits");
    expect(scrolled).toEqual([practice, sizeHeading]);
    expect(document.activeElement).toBe(sizeHeading);
    // The player keeps its step in the hash, so the list leaves it alone.
    expect(window.location.hash).toBe(hash);
  });
});
