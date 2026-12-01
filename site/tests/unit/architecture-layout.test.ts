import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { layout } from "@/diagrams/architecture/layout";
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
