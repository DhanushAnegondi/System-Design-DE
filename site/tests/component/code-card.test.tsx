// CD-1: code on a page built from batch 13 sits in a bordered card, 14 px, any language, with an optional
// plain-words caption. The size and the wrap are measured in a browser (results/batch13/card/browser.txt).
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Code, CodeCard } from "@/components/page/data-blocks";
import { CodeBlock } from "@/components/proto/cards/code-block";

afterEach(cleanup);

// Hand-written: a comment line, a blank line and an indented line, none of which may be lost.
const python = "# one load per hour\n\ndef load(hour):\n    return hour\n";

describe("CodeCard", () => {
  it("shows any language as written, wrapped, in a marked and bordered card", () => {
    const { container } = render(<CodeCard lang="python">{python}</CodeCard>);
    const pre = container.querySelector("[data-code-card] pre")!;
    expect([...pre.querySelectorAll("code > span")].map((line) => line.textContent)).toEqual(["# one load per hour", "", "def load(hour):", "    return hour"]);
    expect(pre.className).toContain("border");
    expect(pre.className).toContain("whitespace-pre-wrap");
    expect(container.querySelector("figcaption")).toBeNull();
  });

  it("keeps muted JSON keys and emphasis when lines wrap, with a break point before each cast", () => {
    const { container } = render(<CodeCard lang="json">{'{\n  "Effect": "a::b"\n}'}</CodeCard>);
    expect([...container.querySelectorAll("[data-key]")].map((e) => e.textContent)).toEqual(['"Effect"']);
    expect(container.querySelectorAll("pre wbr")).toHaveLength(1);
    cleanup();
    // The emphasis ends right before the cast, so the break falls between two pieces.
    render(<CodeBlock lang="sql" code="x::text" emphasis={[{ line: 1, from: 0, to: 1 }]} wrap />);
    expect(document.querySelector("[data-emphasis]")!.textContent).toBe("x");
    expect(document.querySelectorAll("pre wbr")).toHaveLength(1);
    expect(document.querySelector("pre")!.textContent).toBe("x::text");
  });

  it("sets 14 px over the page's own rule for code", () => {
    const { container } = render(<CodeCard>x</CodeCard>);
    const card = container.querySelector("[data-code-card]")!;
    expect(card.className).toContain("[&_pre]:text-[length:14px]");
    expect(card.className).toContain("[&_pre_code]:text-[length:1em]");
  });

  it("captions the card with the words given", () => {
    render(<CodeCard lang="sql" caption="Keep one row per order">select 1</CodeCard>);
    expect(screen.getByText("Keep one row per order").tagName).toBe("FIGCAPTION");
    expect(screen.getByRole("group", { name: "Keep one row per order" })).toBeTruthy();
  });

  it("leaves the old Code block as it was", () => {
    const { container } = render(<Code>select 1</Code>);
    expect(container.innerHTML).toBe('<pre class="mt-4 rounded-md bg-plate p-3 font-mono text-mono-sm whitespace-pre-wrap"><code>select 1</code></pre>');
  });
});
