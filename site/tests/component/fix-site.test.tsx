// Review debt fixes: code.md findings 4, 5, 7, 8, 9, 10, 13. Each test drives what the reader meets.
import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import remarkCollectCites from "../../mdx/remark-collect-cites.mjs";
import { BoardView } from "@/components/boards/view";
import { Contents } from "@/components/page/contents";
import { outcome } from "@/components/page/result-tables";
import { VariantScope } from "@/components/page/variant-scope";
import { TopicList } from "@/components/preview/topic-list";
import { ArchitectureDiagram } from "@/components/proto/architecture/architecture-diagram";
import { QueryLab } from "@/components/query-lab/query-lab";
import { Comparison } from "@/components/stages/source-target-reconciliation/compare";
import type { Moment } from "@/components/stages/source-target-reconciliation/steps";
import architecture from "@/generated/architecture/idempotent-hourly-orders-load.json";
import results from "@/generated/reconciliation/source-target-reconciliation.json";
import naive from "@/generated/traces/question-naive.json";
import loads from "@/generated/traces/question-loads.json";
import { EXCLUDED_BY_CORRECTION } from "@/lib/reconciliation";
import { stripSqlComments } from "@/lib/sql";
import type { Trace } from "@/player/types";

vi.mock("server-only", () => ({}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("4: only the corrected day's cancelled orders are called expected", () => {
  it("matches the six keys the corrected-day filter drops from the captured source", () => {
    const [head, ...lines] = readFileSync("../data/orders/captured/source/after_load_0003.csv", "utf8").trim().split(/\r?\n/);
    const cols = head.split(",");
    const at = (value: string) => Date.parse(value.replace(" ", "T").replace("+00", "Z"));
    const keys = lines
      .map((line) => Object.fromEntries(line.split(",").map((v, i) => [cols[i], v])))
      .filter((r) => r.placed_at.startsWith("2026-11-23") && r.status === "cancelled" && at(r.updated_at) - at(r.placed_at) <= 3_600_000)
      .map((r) => r.order_id);
    expect([...EXCLUDED_BY_CORRECTION].sort()).toEqual([...new Set(keys)].sort());
  });

  it("does not excuse a different missing order after the backfill", () => {
    const backfill = (results.moments as unknown as Moment[]).find((m) => m.step === "backfill-commit")!;
    const lost = { ...backfill, missing: [...backfill.missing, { order_id: "ord_9999", status: "cancelled", amount: "1.00" }] };
    render(<Comparison moment={lost} />);
    expect(document.body.textContent).not.toContain("Expected:");
  });

  it("excuses nothing on a rerun", () => {
    const missing = EXCLUDED_BY_CORRECTION.map((order_id) => ({ side: "missing_in_target", order_id, status: "cancelled" }));
    const verify = { extract_rows: 1, results: { "030_diff_source": missing } };
    expect(outcome(verify, "030_diff_source", "rerun")).toBe("fail: 6 rows");
    expect(outcome(verify, "030_diff_source", "backfill")).toBe("fail: 6 rows, all expected exclusions");
    expect(outcome({ extract_rows: 1, results: { "030_diff_source": missing.slice(1) } }, "030_diff_source", "backfill")).toBe("fail: 5 rows");
  });
});

describe("5: a contents link brings its hidden view up first", () => {
  it("switches to Interactive, then scrolls and focuses the walkthrough", () => {
    const scrolled: boolean[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolled.push(!this.closest("[hidden]"));
    });
    window.history.replaceState(null, "", "/?view=static");
    render(
      <main>
        <Contents />
        <BoardView staticView={<p>boards</p>} interactiveView={<section aria-label="commit"><h2>Step</h2><div data-section="walk">stage</div></section>} />
      </main>,
    );
    fireEvent.click(within(screen.getByRole("navigation", { name: "Contents" })).getByRole("button", { name: "Walkthrough" }));
    expect(scrolled).toEqual([true]);
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "commit" }));
    expect(window.location.search).toBe("");
  });
});

describe("7: leaving the page while fonts load", () => {
  it("does not measure an unmounted diagram", async () => {
    let ready = () => {};
    const fonts = { ready: new Promise<void>((resolve) => (ready = resolve)) };
    Object.defineProperty(document, "fonts", { value: fonts, configurable: true });
    const errors: unknown[] = [];
    const catcher = (e: unknown) => errors.push(e);
    process.on("unhandledRejection", catcher);
    const view = render(
      <VariantScope variants={architecture.variants} traces={[naive, loads] as unknown as Trace[]}>
        <ArchitectureDiagram id="idempotent-hourly-orders-load" />
      </VariantScope>,
    );
    fireEvent.click(document.querySelector('[data-id="postgres"]')!);
    view.unmount();
    await act(async () => ready());
    await new Promise((resolve) => setTimeout(resolve, 20));
    process.off("unhandledRejection", catcher);
    Reflect.deleteProperty(document, "fonts");
    expect(errors).toEqual([]);
  });
});

describe("8: a built topic with no preview entry", () => {
  it("stops the build and names the slug", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const topic = { slug: "not-in-arch", title: "T", summary: "s", href: "/t/", tool: "kafka", icon: null };
    expect(() => render(<TopicList sections={[{ id: "a", title: "A", built: [topic], planned: [] }]} />)).toThrow(/not-in-arch/);
  });
});

describe("9: identical result rows are not a difference", () => {
  it("matches each duplicate once", () => {
    const view = (rows: (string | number)[][]) => ({ sql: "select 1", columns: ["region", "n"], rows, rowCount: rows.length, reads: [] });
    const rows = [["East", 7], ["East", 7]];
    const model = {
      database: "d", engine: "e", capturedAt: "2026-11-26T00:00:00Z", schema: { tables: [] },
      queries: [{ id: "q1", chip: "Q1", label: "twice", persona: "p", question: "?", modules: [], correct: view(rows), trap: { ...view(rows), why: "w" } }],
    };
    render(<QueryLab model={model as never} />);
    fireEvent.click(screen.getByRole("button", { name: "Trap" }));
    expect(screen.getByText("0 of 2 rows differ from the correct result.")).toBeTruthy();
  });
});

describe("10: hiding comments keeps the statement", () => {
  it.each([
    ["select 1/* note */as answer", "select 1 as answer"],
    ["select $$text -- intact$$ as value", "select $$text -- intact$$ as value"],
    ["select $a$ /* kept */ $a$", "select $a$ /* kept */ $a$"],
    ["select 1 /* a /* b */ c */\nfrom t", "select 1\nfrom t"],
    ["/* don't */ select 'a'", " select 'a'"],
  ])("%s", (sql, shown) => expect(stripSqlComments(sql)).toBe(shown));
});

describe("13: citations stay where the author put them", () => {
  it("does not move or merge two citations of one paragraph", () => {
    const cite = (id: string) => ({ type: "mdxJsxTextElement", name: "Cite", attributes: [{ type: "mdxJsxAttribute", name: "id", value: id }], children: [] });
    const tree = { type: "root", children: [{ type: "paragraph", children: [{ type: "text", value: "one " }, cite("a"), { type: "text", value: " two " }, cite("b")] }] };
    const before = structuredClone(tree);
    const file = { data: {} as { cites?: string[] } };
    remarkCollectCites()(tree, file);
    expect(file.data.cites).toEqual(["a", "b"]);
    expect(tree).toEqual(before);
  });
});
