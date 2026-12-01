import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FRAME_CHROME, layout } from "@/diagrams/architecture/layout";
import { ArchitectureView, type ArchitectureViewProps } from "@/diagrams/architecture/render";
import type { ArchitectureData } from "@/diagrams/architecture/types";
import json from "@/generated/architecture/idempotent-hourly-orders-load.json";
import reconciliation from "@/generated/stage/source-target-reconciliation.json";

const data = json as ArchitectureData;

// Node 168x128, column gap 56, row gap 40, padding 24: x = 24 + stage * 224, y = 24 + lane * 168.
describe("layout", () => {
  it("places three nodes from stage and lane", () => {
    const { nodes, width, height } = layout(data);
    expect(nodes.scheduler).toEqual({ x: 24, y: 24, w: 168, h: 128 }); // stage 0, lane 0
    expect(nodes.extract).toEqual({ x: 248, y: 192, w: 168, h: 128 }); // stage 1, lane 1
    expect(nodes.iceberg).toEqual({ x: 920, y: 192, w: 168, h: 128 }); // stage 4, lane 1
    expect([width, height]).toEqual([1112, 344]); // 920 + 168 + 24, 192 + 128 + 24
  });

  it("moves only the node whose stage changes", () => {
    const moved = { ...data, nodes: data.nodes.map((n) => (n.id === "scheduler" ? { ...n, stage: 2 } : n)) };
    const { scheduler: before, ...rest } = layout(data).nodes;
    const { scheduler: after, ...restAfter } = layout(moved).nodes;
    expect(before.x).toBe(24);
    expect(after).toEqual({ x: 472, y: 24, w: 168, h: 128 });
    expect(restAfter).toEqual(rest);
  });

  // Narrow: node 160x88, column gap 12, row gap 32, padding 4: x = 4 + lane * 172, y = 4 + stage * 120.
  it("lays stages top to bottom when vertical, and fits a 390 px screen", () => {
    const { nodes, edges, width, height } = layout(data, true);
    expect(nodes.scheduler).toEqual({ x: 4, y: 4, w: 160, h: 88 });
    expect(nodes.iceberg).toEqual({ x: 176, y: 484, w: 160, h: 88 });
    expect([width, height]).toEqual([340, 576]);
    expect(edges["postgres-to-extract"]).toBe("M256 92C259 108 259 108 256 124");
    expect(edges["scheduler-to-extract"]).toBe("M84 92C84 149 107 168 176 168");
  });

  it("routes edges as smooth threads, one port per direction", () => {
    const { edges } = layout(data);
    expect(edges["postgres-to-extract"]).toBe("M192 256C220 261 220 261 248 256"); // same lane: level, one slight arc
    expect(edges["scheduler-to-extract"]).toBe("M192 88C297 88 332 114 332 192"); // lane down: into the top of extract
  });
});

describe("labels", () => {
  // The target is one lane below the check: the wire leaves level at y = 24 + 168 + 64 = 256 and turns up.
  // "data files" stacks upwards in 13 px lines, so its last baseline is 256 + 16 + 13 and its first 256 + 16.
  it("starts a stacked label on an upward edge low enough to clear its wire", () => {
    const { labels } = layout(reconciliation as ArchitectureData);
    expect(labels["target-to-check"].y).toBe(285);
  });
});

describe("ArchitectureView", () => {
  const html = (props: Partial<ArchitectureViewProps> = {}) => {
    const root = document.createElement("div");
    root.innerHTML = renderToStaticMarkup(createElement(ArchitectureView, { data, ...props }));
    return root;
  };
  const ids = (root: Element) => [...root.querySelectorAll("[data-id]")].map((e) => e.getAttribute("data-id"));
  const item = (root: Element, id: string) => root.querySelector<HTMLElement>(`[data-id="${id}"]`)!;

  it("draws nodes then edges in data order, with spoken names", () => {
    const root = html();
    expect(ids(root)).toEqual([...data.nodes, ...data.edges].map((x) => x.id));
    expect(item(root, "staging").getAttribute("aria-label")).toBe(`CSV staging file: ${data.nodes[3].role}`);
    expect(item(root, "staging-to-merge").getAttribute("aria-label")).toBe(
      "CSV staging file to PyIceberg load: CSV rows.",
    );
    expect(root.querySelectorAll("img")).toHaveLength(5); // staging has no logo
  });

  it("dashes only docs-evidence nodes", () => {
    const root = html();
    const dashed = data.nodes.filter((n) => item(root, n.id).style.border.includes("dashed")).map((n) => n.id);
    expect(dashed).toEqual(["scheduler"]);
  });

  it("marks accented and dimmed ids, and drops hidden ids with their edges", () => {
    const root = html({ accented: ["merge-to-iceberg"], dimmed: ["extract"], hidden: ["scheduler"] });
    expect(item(root, "merge-to-iceberg").getAttribute("data-tier")).toBe("accent");
    expect(item(root, "extract").getAttribute("data-tier")).toBe("dimmed");
    expect(item(root, "merge").getAttribute("data-tier")).toBe("active");
    expect(ids(root)).not.toContain("scheduler");
    expect(ids(root)).not.toContain("scheduler-to-extract");
  });

  it("passes the caller's props to each item", () => {
    const root = html({ itemProps: () => ({ tabIndex: 0 }) });
    expect(root.querySelectorAll('[data-id][tabindex="0"]')).toHaveLength(11);
  });
});

// item 10b: at 1280x800 the frame is 1280 - FRAME_CHROME wide; the full drawing is 1112 and scrolled inside it.
describe("compact layout", () => {
  const compact = layout(data, false, true);
  const wide = layout(data);

  it("fits the frame of a 1280 px viewport and keeps the full drawing for 1440", () => {
    expect(compact.width).toBeLessThanOrEqual(1280 - FRAME_CHROME);
    expect(wide.width).toBeLessThanOrEqual(1440 - FRAME_CHROME);
  });

  it("keeps stage and lane order, and a gap wide enough for every edge label", () => {
    const { nodes } = compact;
    expect(nodes.scheduler.y).toBe(wide.nodes.scheduler.y);
    expect(nodes.iceberg.x).toBeGreaterThan(nodes.extract.x);
    expect(compact.height).toBe(wide.height);
    // Level edges stack one word per line in 10.5 px mono (about 6.6 px a character) between two boxes: the gap
    // must hold the longest word and 2 px of air each side.
    const level = data.edges.filter((e) => nodes[e.from].y === nodes[e.to].y);
    expect(level.length).toBeGreaterThan(0);
    for (const e of level) {
      const word = Math.max(...(e.label ?? "").split(" ").map((w) => w.length));
      const gap = nodes[e.to].x - (nodes[e.from].x + nodes[e.from].w);
      expect(gap, e.id).toBeGreaterThanOrEqual(word * 6.6 + 4);
    }
  });
});

// FRAME_CHROME copies the shell: if one of these classes changes, the board scrolls sideways again.
describe("frame chrome", () => {
  const src = (p: string) => readFileSync(`src/${p}`, "utf8");
  it("matches the sidebar, page gutters, scrollbar and border it copies", () => {
    expect(src("app/layout.tsx")).toContain("lg:ml-64"); // 16rem = 256
    expect(src("components/page/topic-page.tsx")).toContain("sm:px-6"); // 2 x 24
    expect(256 + 48 + 2 + 15 + 2).toBe(FRAME_CHROME); // sidebar, gutters, border, scrollbar, 2 spare
  });

  it("pins the vertical query literal to the compact drawing", () => {
    const literal = `max-[${layout(data, false, true).width + FRAME_CHROME - 1}px]`;
    expect(src("components/proto/architecture/architecture-interactive.tsx")).toContain(literal);
  });
});
