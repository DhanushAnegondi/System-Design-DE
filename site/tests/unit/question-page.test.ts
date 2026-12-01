// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pages } from "@/content/registry";

describe("the question page's citations", () => {
  const entry = pages.find((p) => p.slug === "idempotent-hourly-orders-load")!;
  const read = () => readFileSync(join(process.cwd(), "src/content/questions/idempotent-hourly-orders-load.mdx"), "utf8");
  const cited = () => [...new Set([...read().matchAll(/<Cite id="([^"]+)"/g)].map((m) => m[1]))];

  it("are numbered by the registry in first-appearance order", () => {
    expect(cited().length).toBeGreaterThan(0);
    expect(entry.cards).toEqual(cited());
  });

  it("each have a source card", () => {
    const missing = entry.cards.filter((id) => !existsSync(join(process.cwd(), "..", "content/sources", `${id.replace("--", "/")}.md`)));
    expect(missing).toEqual([]);
    expect(entry.cards.length).toBeGreaterThan(0);
  });

  it("list every card the architecture diagram cites", () => {
    const file = readFileSync(join(process.cwd(), "..", "data/orders/architecture", `${entry.slug}.yaml`), "utf8");
    const used = [...file.matchAll(/cards: \[([^\]]+)\]/g)].flatMap((m) => m[1].split(", "));
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((id) => !(entry.cards as string[]).includes(id))).toEqual([]);
  });
});

describe("the question page's reading order", () => {
  const dir = "src/components/stages/idempotent-hourly-orders-load";
  const mdx = readFileSync(join(process.cwd(), "src/content/questions/idempotent-hourly-orders-load.mdx"), "utf8");
  const page = readFileSync(join(process.cwd(), dir, "index.tsx"), "utf8");

  it("draws the overlap as three timestamps in order, labelled as an example", () => {
    const timeline = /<ol id="overlap-timeline"[^]*?<\/ol>/.exec(mdx)?.[0] ?? "";
    expect([...timeline.matchAll(/<time>([^<]+)<\/time>/g)].map((m) => m[1])).toEqual(["00:59:58", "01:00:00", "01:00:03"]);
    expect(mdx).toContain("Example times;");
  });

  it("holds no method-and-limits block: nothing about how the page knows what it says", () => {
    expect(mdx).not.toMatch(/Method and limits|docs (also )?do not|pages checked/);
    expect(mdx.indexOf('<section data-section="practice">')).toBeGreaterThan(mdx.indexOf('<section data-section="scale">'));
  });

  it("explains the capture method after How this was made, not under the title", () => {
    expect(page.indexOf("write and commit frames reconstruct")).toBeGreaterThan(page.indexOf("note: ("));
    expect(page).not.toContain("Architecture walkthrough.");
  });
});

describe("the question page's production-scale arithmetic", () => {
  const load = (topic: string) =>
    (JSON.parse(readFileSync(join(process.cwd(), "..", "data", topic, "derived/estimate.json"), "utf8")) as {
      estimates: { id: string; value: number; inputs: Record<string, number> }[];
    }).estimates;

  it("is 100 times the base assumptions", () => {
    const scale = load("orders-scale");
    expect(scale.map((e) => [e.id, e.value])).toEqual([
      ["change_rows_per_day", 150_000_000],
      ["rows_per_second_mean", 1736.11],
      ["rows_per_second_peak", 5208.33],
      ["change_bytes_per_day", 18_000_000_000],
    ]);
    const base: Record<string, number> = Object.assign({}, ...load("orders").map((e) => e.inputs));
    const inputs: Record<string, number> = Object.assign({}, ...scale.map((e) => e.inputs));
    for (const name of ["orders_per_day", "changes_per_order", "peak_to_average_ratio"]) expect(inputs[name], name).toBe(base[name]);
    expect(inputs.bytes_per_row_parquet).toBe(base.bytes_per_row);
    expect(inputs.scale_factor).toBe(100);
  });
});

describe("the question page's large-scale content", () => {
  const mdx = readFileSync(join(process.cwd(), "src/content/questions/idempotent-hourly-orders-load.mdx"), "utf8");

  it("shows the 100x sizing and design open, not behind a disclosure", () => {
    const scale = /<section data-section="scale">[^]*?<\/section>/.exec(mdx)?.[0] ?? "";
    expect(scale).toContain("<ScaleEstimates />");
    expect(scale).not.toMatch(/<Reveal|<details/);
  });
});
