// The per-topic architecture data (home preview and production board) and its placement.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { place } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { pages } from "@/content/registry";

const topics = Object.values(arch);
// The thread drawing. A topic with tiers is placed by placeTiers and checked in tests/component/arch-tiers.test.tsx.
const threaded = topics.filter((t) => !t.tiers);

describe("the topic architecture data", () => {
  it("has one entry for each built page and no other", () => {
    expect(Object.keys(arch).sort()).toEqual(pages.map((p) => p.slug).sort());
  });

  it.each(topics)("$slug: every node cites a source card that exists", (topic) => {
    for (const node of topic.nodes) {
      expect(node.cards.length, node.id).toBeGreaterThan(0);
      for (const id of node.cards) {
        expect(existsSync(join(process.cwd(), "..", "content/sources", `${id.replace("--", "/")}.md`)), id).toBe(true);
      }
    }
  });

  it.each(topics)("$slug: edges and the group name real nodes, no two nodes share a cell, no DuckDB", (topic) => {
    const ids = topic.nodes.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(topic.nodes.map((n) => n.at.join())).size).toBe(ids.length);
    for (const edge of topic.edges) expect(ids).toEqual(expect.arrayContaining([edge.from, edge.to]));
    for (const id of topic.group?.nodes ?? []) expect(ids).toContain(id);
    expect(JSON.stringify(topic)).not.toMatch(/duckdb/i);
  });

  it("the Iceberg board names the production services around the table", () => {
    const names = arch["iceberg-one-commit"].nodes.map((n) => n.icon);
    expect(names).toEqual(expect.arrayContaining(["postgres", "service", "msk", "flink", "spark", "glue", "s3", "snowflake", "airflow", "web", "api"]));
  });
});

describe("the production choices", () => {
  const edges = (slug: string) => arch[slug].edges.map((e) => `${e.from}>${e.to}:${e.label}`);

  it.each([["iceberg-one-commit", "changes"], ["idempotent-hourly-orders-load", "all+CDC"]])("%s: change capture reads the Postgres WAL", (slug, label) => {
    expect(edges(slug).filter((e) => /^postgres>(capture|dms):/.test(e)).map((e) => e.split(":")[1])).toEqual([label]);
    expect(arch[slug].nodes.map((n) => n.job).join(" ")).toMatch(/\bWAL\b/);
  });

  it("the change data capture board reads the app database log and has a task write the order tables", () => {
    expect(edges("cdc-wal-debezium")).toEqual(expect.arrayContaining(["db>capture:log", "pipe>changes:load", "apply>targets:write"]));
  });

  it("the hourly load takes changes through DMS, not a query on the source", () => {
    expect(edges("idempotent-hourly-orders-load")).toEqual(expect.arrayContaining(["postgres>dms:all+CDC", "dms>staging:files", "staging>merge:read", "merge>glue:commit"]));
  });

  it("the partition board names the engine that changes the spec", () => {
    expect(edges("iceberg-partition-evolution")).toContain("spark>glue:spec");
  });

  it("uses no Trino", () => {
    expect(JSON.stringify(arch)).not.toMatch(/trino/i);
  });
});

describe.each([false, true])("placement, narrow=%s", (narrow) => {
  // An edge may touch only the two boxes it joins. It is one cubic, so it is walked at 100 points.
  it.each(threaded)("$slug: every edge is a curve that runs through no third node", (topic) => {
    const { boxes, edges, width, height } = place(topic, narrow);
    for (const { edge, curve } of edges) {
      const [p0, , c2, p3] = curve;
      const name = `${edge.from}-${edge.to}`;
      // The head arrives nearly square to its box: the last tangent is within 15 degrees of an axis.
      const [dx, dy] = [Math.abs(p3[0] - c2[0]), Math.abs(p3[1] - c2[1])];
      expect(Math.min(dx, dy) / Math.max(dx, dy), `${name} head is skew`).toBeLessThan(0.27);
      const off = curve.slice(1, 3).map(([x, y]) => ((p3[0] - p0[0]) * (y - p0[1]) - (p3[1] - p0[1]) * (x - p0[0])) / Math.hypot(p3[0] - p0[0], p3[1] - p0[1]));
      expect(Math.max(...off.map(Math.abs)), `${name} is a ruled line`).toBeGreaterThan(1);
      // Two nodes in one row or column are joined level, by one slight arc: no forced S.
      const [a, b] = [edge.from, edge.to].map((id) => topic.nodes.find((n) => n.id === id)!.at);
      if (a[0] === b[0] || a[1] === b[1]) {
        const across = (a[1] === b[1]) !== narrow ? 1 : 0;
        expect(p0[across], `${name} is a forced S`).toBe(p3[across]);
        expect(off[0] * off[1], `${name} waves`).toBeGreaterThan(0);
        expect(Math.max(...off.map(Math.abs)), `${name} bends too much`).toBeLessThanOrEqual(8);
      }
      for (let step = 0; step <= 100; step++) {
        const t = step / 100;
        const weights = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
        const [x, y] = [0, 1].map((axis) => weights.reduce((sum, w, i) => sum + w * curve[i][axis], 0));
        for (const node of topic.nodes) {
          if (node.id === edge.from || node.id === edge.to) continue;
          const b = boxes[node.id];
          expect(x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h, `${name} crosses ${node.id}`).toBe(false);
        }
      }
    }
    for (const b of Object.values(boxes)) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(width);
      expect(b.y + b.h).toBeLessThanOrEqual(height);
    }
  });

  // 11 px mono: about 6.6 px a character, 11 px high. Closer than 12 px, two words read as one phrase. A phone draws none.
  it.skipIf(narrow).each(threaded)("$slug: no two edge words overlap", (topic) => {
    const words = place(topic, narrow).edges.flatMap(({ edge, label: { x, y, anchor } }) => {
      if (!edge.label) return [];
      const w = edge.label.length * 6.6;
      const left = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
      return [{ name: `${edge.from}>${edge.to}`, left, right: left + w, y }];
    });
    const hits = words.flatMap((a, i) => words.slice(i + 1).filter((b) => a.left < b.right + 12 && b.left < a.right + 12 && Math.abs(a.y - b.y) < 11).map((b) => `${a.name} | ${b.name}`));
    expect(hits).toEqual([]);
  });

  it("keeps a request and its answer apart, each word outside the pair beside its own line", () => {
    const { edges } = place(arch["circuit-breaker"], narrow);
    const pair = ["state>opsapi", "opsapi>state"].map((key) => edges.find(({ edge }) => `${edge.from}>${edge.to}` === key)!);
    const across = narrow ? 0 : 1;
    const [near, far] = pair.map((e) => ({ at: e.curve[0][across], label: e.label })).sort((p, q) => p.at - q.at);
    expect(far.at - near.at).toBeGreaterThanOrEqual(32);
    if (narrow) return; // a phone draws no edge words
    expect(near.label.y).toBeLessThan(near.at);
    expect(near.at - near.label.y).toBeLessThanOrEqual(8);
    expect(far.label.y).toBeGreaterThan(far.at);
    expect(far.label.y - far.at).toBeLessThanOrEqual(16);
  });

  it("fits its screen", () => {
    // The board's column is 982 px at 1440; the card on a 390 px phone leaves 341 px.
    expect(threaded.length).toBeGreaterThan(0);
    for (const topic of threaded) expect(place(topic, narrow).width, topic.slug).toBeLessThanOrEqual(narrow ? 341 : 982);
  });

  // Two lines closer than 15 px read as one, which also covers a crossing. Boards laid out with `spread` hold this.
  it.each(threaded.filter((t) => t.spread))("$slug: no two edges cross, merge or share a port", (topic) => {
    const lines = place(topic, narrow).edges.map(({ edge, curve }) => ({
      name: `${edge.from}>${edge.to}`,
      points: Array.from({ length: 61 }, (_, i) => {
        const t = i / 60;
        const weights = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
        return [0, 1].map((axis) => weights.reduce((sum, w, k) => sum + w * curve[k][axis], 0));
      }),
    }));
    const merged = lines.flatMap((a, i) =>
      lines.slice(i + 1).filter((b) => a.points.some(([x, y]) => b.points.some(([u, v]) => Math.hypot(x - u, y - v) < 15))).map((b) => `${a.name} | ${b.name}`),
    );
    // One true crossing stays: App database to Replication passes the warehouse's read by the Reporting API.
    expect(merged).toEqual(topic.slug === "full-and-incremental-loads" ? ["db>repl | wh>report"] : []);
  });
});
