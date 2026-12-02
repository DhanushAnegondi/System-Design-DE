import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LabPage from "@/app/kit/c12/page";
import { CodeBlock } from "@/components/proto/cards/code-block";
import fixture from "../fixtures/lab/c12.json";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

// jsdom lays nothing out, so the two widths that decide overflow are given.
const widths = (scroll: number, client: number) => {
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(scroll);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(client);
};
const pre = () => document.querySelector("pre")!;
const texts = (selector: string) => [...document.querySelectorAll(selector)].map((e) => e.textContent);

describe("C12 code block", () => {
  it("wraps only the given characters in the emphasis, and keeps the text unchanged", () => {
    const code = '{\n  "amount": 155,\n  "rows": 155\n}';
    render(<CodeBlock lang="json" code={code} emphasis={[{ line: 2, from: 12, to: 15 }]} />);
    expect(texts("[data-emphasis]")).toEqual(["155"]);
    expect(document.querySelector("[data-emphasis]")!.previousSibling!.textContent).toBe(": ");
    expect(pre().textContent).toBe(code);
  });

  it("emphasises part of a key and more than one range on a line", () => {
    render(
      <CodeBlock
        lang="json"
        code={'  "amount": 155,'}
        emphasis={[
          { line: 1, from: 3, to: 6 },
          { line: 1, from: 12, to: 13 },
        ]}
      />,
    );
    expect(texts("[data-emphasis]")).toEqual(["amo", "1"]);
    expect(texts("[data-key]")).toEqual(['"', 'unt"']);
    expect(pre().textContent).toBe('  "amount": 155,');
  });

  it("mutes JSON keys, not string values, and nothing in SQL", () => {
    render(<CodeBlock lang="json" code={'{\n  "a \\"b\\"": "c: d"\n}'} />);
    expect(texts("[data-key]")).toEqual(['"a \\"b\\""']);
    cleanup();
    render(<CodeBlock lang="sql" code={'select\n  "order id": x'} />);
    expect(texts("[data-key]")).toEqual([]);
  });

  it("is focusable only when it overflows", async () => {
    widths(600, 300);
    render(<CodeBlock lang="sql" code="select 1" />);
    await act(async () => {});
    expect(pre().getAttribute("tabindex")).toBe("0");
    cleanup();
    widths(300, 300);
    render(<CodeBlock lang="sql" code="select 1" />);
    await act(async () => {});
    expect(pre().hasAttribute("tabindex")).toBe(false);
  });

  it("rechecks focusability when the code changes", async () => {
    widths(300, 300);
    const { rerender } = render(<CodeBlock lang="sql" code="select 1" />);
    await act(async () => {});
    expect(pre().hasAttribute("tabindex")).toBe(false);
    widths(600, 300);
    rerender(<CodeBlock lang="sql" code="select order_id, status, changed_at from orders" />);
    await act(async () => {});
    expect(pre().getAttribute("tabindex")).toBe("0");
  });

  it("names the statement from its caption, else from its language", () => {
    render(<CodeBlock lang="sql" code="select 1" caption="count the rows" />);
    expect(screen.getByRole("group", { name: "count the rows" })).toBe(pre());
    expect(screen.getByRole("figure").querySelector("figcaption")!.textContent).toBe("count the rows");
    cleanup();
    render(<CodeBlock lang="sql" code="select 1" />);
    expect(screen.getByRole("group", { name: "SQL" })).toBe(pre());
    expect(document.querySelector("figcaption")).toBeNull();
  });
});

describe("/kit/c12/", () => {
  const file = (path: string) =>
    readFileSync(resolve(__dirname, "../../..", path), "utf8").replace(/\r\n/g, "\n").replace(/\n$/, "");

  it.each(Object.entries(fixture))("%s fixture is the text of its committed file", (_, spec) => {
    expect(spec.code).toBe(file(spec.source));
  });

  it("shows both blocks by default and no parity marker", () => {
    render(<LabPage />);
    expect(screen.getAllByRole("group")).toHaveLength(2);
    expect(document.querySelector("[data-parity-state]")).toBeNull();
  });

  it("?state=json shows the manifest list with its snapshot id as written and 155 emphasised", async () => {
    window.history.replaceState(null, "", "/?state=json");
    render(<LabPage />);
    await act(async () => {});
    expect(document.querySelectorAll("pre")).toHaveLength(1);
    expect(document.querySelector('[data-parity-state="json"]')).not.toBeNull();
    expect(pre().textContent).toContain('"snapshot_id": 1673427146111657993,');
    expect(texts("[data-emphasis]")).toEqual(["155"]);
    expect(texts("[data-key]")).toHaveLength(16);
  });

  it("?state=sql shows the duplicate-key statement", async () => {
    window.history.replaceState(null, "", "/?state=sql");
    render(<LabPage />);
    await act(async () => {});
    expect(document.querySelectorAll("pre")).toHaveLength(1);
    expect(document.querySelector('[data-parity-state="sql"]')).not.toBeNull();
    expect(pre().textContent).toContain("having count(*) > 1");
  });

  it("falls back to the default view for an unknown state", () => {
    window.history.replaceState(null, "", "/?state=nope");
    render(<LabPage />);
    expect(screen.getAllByRole("group")).toHaveLength(2);
    expect(document.querySelector("[data-parity-state]")).toBeNull();
  });
});
