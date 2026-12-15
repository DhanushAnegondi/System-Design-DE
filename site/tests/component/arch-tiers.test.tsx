// The tiers board (AD-1, AD-2, SC-6): a topic that declares `tiers` is drawn as dashed groups with large unboxed
// icons and elbow arrows; the phone stacks the tiers. Topics without tiers keep the thread drawing.
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { sample } from "@/app/kit/arch-tiers/sample";
import { type Box, placeTiers } from "@/components/preview/layout";
import { ProductionBoard } from "@/components/preview/production-board";
import { arch } from "@/content/arch";
import { small as lateSmall } from "@/content/arch/late-clickstream-events";
import { small as warehouseSmall } from "@/content/arch/exactly-once-kafka-to-warehouse";
import { switchBoard as migrationSwitch } from "@/content/arch/warehouse-migration-cutover";
import { readBoard } from "@/content/arch/small-files-and-compaction";
import { nightlyCheck } from "@/content/arch/windows-and-stream-joins";
import type { TopicArch } from "@/content/arch/types";

afterEach(cleanup);

// A page's second board is its own tab, not in the index; it still has to place and route.
const tiered = [sample, lateSmall, warehouseSmall, migrationSwitch, nightlyCheck, readBoard, ...Object.values(arch).filter((t) => t.tiers)];
const labelled = (topic: TopicArch) => topic.tiers!.filter((t) => t.label).map((t) => t.label!);

type Pt = [number, number];
const points = (d: string) => (d.match(/-?[\d.]+/g)!.map(Number).reduce<Pt[]>((all, n, i, a) => (i % 2 ? [...all, [a[i - 1], n]] : all), []));
const inside = ([x, y]: Pt, b: Box) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;
const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Every pixel or so along the path's points: straight runs and the rounded corners between them. */
const walk = (d: string) => points(d).flatMap((p, i, all) => (i ? Array.from({ length: 201 }, (_, k): Pt => [all[i - 1][0] + ((p[0] - all[i - 1][0]) * k) / 200, all[i - 1][1] + ((p[1] - all[i - 1][1]) * k) / 200]) : []));

describe.each([false, true])("tiers placement, narrow=%s", (narrow) => {
  it.each(tiered)("$slug: every node is in one tier, inside its box; boxes stay apart and on the board", (topic) => {
    expect(topic.tiers!.flatMap((t) => t.nodes).sort()).toEqual(topic.nodes.map((n) => n.id).sort());
    const { boxes, tiers, width, height } = placeTiers(topic, narrow);
    expect(width).toBeLessThanOrEqual(narrow ? 341 : 972);
    for (const [i, tier] of tiers.entries()) {
      for (const [j, other] of tiers.entries()) if (i < j) expect(overlap(tier.box, other.box), `${tier.label} on ${other.label}`).toBe(false);
      for (const node of topic.nodes) {
        const b = boxes[node.id];
        const mine = tier.nodes.includes(node.id);
        if (mine) expect(b.x >= tier.box.x && b.x + b.w <= tier.box.x + tier.box.w && b.y >= tier.box.y && b.y + b.h <= tier.box.y + tier.box.h, `${node.id} spills`).toBe(true);
        else expect(overlap(b, tier.box), `${node.id} in ${tier.label}`).toBe(false);
      }
    }
    for (const box of [...Object.values(boxes), ...tiers.map((t) => t.box)]) {
      expect(box.x >= 0 && box.y >= 0 && box.x + box.w <= width && box.y + box.h <= height).toBe(true);
    }
  });

  it.each(tiered)("$slug: arrows run level or upright and cross no third node or foreign tier", (topic) => {
    const { boxes, tiers, edges, width } = placeTiers(topic, narrow);
    expect(edges).toHaveLength(topic.edges.length);
    for (const { edge, d } of edges) {
      const name = `${edge.from}>${edge.to}`;
      // A rounded corner is one Q between two straight runs; there is no cubic thread here (AD-2).
      expect(d, name).not.toContain("C");
      let [x0, y0] = [0, 0];
      for (const [, command, args] of d.matchAll(/([MLQ])([^MLQ]+)/g)) {
        const [x, y] = points(args).at(-1)!;
        if (command === "L") expect(Math.min(Math.abs(x - x0), Math.abs(y - y0)), `${name} has a slant`).toBeLessThan(0.01);
        [x0, y0] = [x, y];
      }
      const own = tiers.filter((t) => t.nodes.includes(edge.from) || t.nodes.includes(edge.to));
      const samples = walk(d);
      for (const [x, y] of samples) expect(x >= 0 && x <= width && y >= 0, `${name} leaves the board`).toBe(true);
      for (const node of topic.nodes) {
        if (node.id !== edge.from && node.id !== edge.to) expect(samples.some((p) => inside(p, boxes[node.id])), `${name} crosses ${node.id}`).toBe(false);
      }
      const labelled = tiers.filter((t) => t.label);
      expect(labelled.length, "no titled tier to check").toBeGreaterThan(0);
      for (const tier of labelled) {
        if (own.includes(tier)) continue;
        expect(samples.some((p) => inside(p, tier.box)), `${name} crosses the ${tier.label} tier`).toBe(false);
      }
    }
  });
});

// Only a fan out (one source) or a fan in (one target) may share a trunk; any other shared run reads as one line.
it.each(tiered.flatMap((topic) => [false, true].map((narrow) => ({ slug: topic.slug, topic, narrow }))))("$slug, narrow=$narrow: unrelated arrows never run along each other", ({ topic, narrow }) => {
  const lines = placeTiers(topic, narrow).edges.map(({ edge, points: p }) => ({ edge, name: `${edge.from}>${edge.to}`, runs: p.slice(1).map((end, i) => [p[i], end]) }));
  const along = (a: Pt[], b: Pt[]) =>
    [0, 1].some((axis) => {
      const other = 1 - axis;
      const level = [...a, ...b].every((q) => Math.abs(q[axis] - a[0][axis]) < 6);
      return level && Math.min(Math.max(a[0][other], a[1][other]), Math.max(b[0][other], b[1][other])) - Math.max(Math.min(a[0][other], a[1][other]), Math.min(b[0][other], b[1][other])) > 1;
    });
  const merged = lines.flatMap((a, i) =>
    lines
      .slice(i + 1)
      .filter((b) => a.edge.from !== b.edge.from && a.edge.to !== b.edge.to && a.runs.some((r) => b.runs.some((s) => along(r, s))))
      .map((b) => `${a.name} | ${b.name}`),
  );
  expect(merged).toEqual([]);
});

// Opted-in boards (U2): a titled group per tier, and every arrow runs into the group to its own node.
const ONTO: Record<string, string[]> = {
  "catalogs": ["Catalog", "Compute", "Consumers", "Governance", "Riders writer", "Rides writers", "Storage"],
  "windows-and-stream-joins": ["Apps", "Finance", "Kafka", "PostgreSQL", "Processing", "Watch"],
  "windows-and-stream-joins-nightly": ["Apps", "PostgreSQL", "Processing"],
  "flink-state-checkpoints": ["Apps", "Durable storage", "Kafka", "Processing", "Serving", "Watch"],
  "streaming-into-iceberg": ["Apps", "Catalog", "Files", "Kafka", "Serving", "Stream", "Upkeep", "Watch"],
  "quality-dimension-checks": ["Check", "Load", "Ride app", "Warehouse", "Watch"],
  "data-contracts": ["Intake", "Producer", "Serving", "Storage", "Transform", "Watch"],
  "pipeline-tests-write-audit-publish": ["Publish", "Read", "Ride app", "Stage and audit"],
  "freshness-volume-anomaly-checks": ["Check", "Load", "Plan", "Source", "Warehouse", "Watch"],
  "pipeline-observability-lineage": ["Orchestration", "Outside", "Processing", "Storage", "Watch"],
  "streaming-monitoring": ["Kafka", "On-call", "Processing", "Source", "Storage", "Watch"],
  "reliability-and-recovery": ["Processing", "Recovery", "Source", "Storage", "Transport", "Watch"],
  "data-platform-layers": ["Catalog", "Compute", "Consumers", "Orchestration", "Query", "Source", "Storage", "Watch"],
  "query-engines-over-the-lake": ["Catalog", "Dashboard", "Long scan", "Storage", "Watch", "Writer"],
  "orchestration-at-platform-scale": ["Build", "Compute", "Orchestrator", "Ready", "Status", "Tables", "Watch", "Writer"],
  "governance-access-retention": ["Inputs", "Jobs", "Read and audit", "Tables"],
  "batch-stream-or-replay": ["App", "Jobs", "Log", "Serve", "Tables"],
  "cdc-to-lakehouse": ["App", "Capture", "Serve", "Warehouse"],
  "medallion-lakehouse": ["App", "Bronze", "Gold", "Serve", "Silver"],
  "realtime-analytics-serving": ["App", "Jobs", "Log and files", "Serve", "Tables"],
  "batch-elt-warehouse": ["App", "Build and swap", "Landing", "Load", "Serve"],
  "delete-a-user-everywhere": ["App", "Control", "Safety", "Stream, lake, warehouse"],
  "dedup-a-million-events-per-second": ["Ingest", "Process", "Publish", "Raw storage"],
  "ad-click-aggregation": ["App", "Log", "Process", "Serve", "Store"],
  "log-analytics-platform": ["App", "Log", "Serve", "Store"],
  "food-delivery-metrics": ["App", "Build", "Events", "Live", "Serve", "Warehouse"],
  "replicate-oltp-to-lake": ["App", "Capture", "Lake and serve", "Warehouse"],
  "payment-fraud-signals": ["App", "Control", "Stores", "Stream"],
  "warehouse-migration-cutover": ["App", "Sides", "Switch"],
  "warehouse-migration-cutover-switch": ["Read", "Switch"],
  "data-platform-for-new-company": ["Load", "Serve", "Sources", "Warehouse"],
  "airflow-dag-run": ["Airflow", "Data", "Finance", "Rides", "Tasks"],
  "spark-batch-shuffle": ["Job", "Load", "Report", "Rides"],
  "event-time-watermarks": ["Processing", "Repair", "Serving", "Source", "Storage", "Watch"],
  "kafka-delivery-guarantees": ["Fares", "Ledger", "Stream", "Watch"],
  "spark-structured-streaming": ["Processing", "Readers", "Source", "Storage", "Watch"],
  "ingestion-patterns": ["Event stream", "Our app", "Payments", "Repairs", "Warehouse"],
  "postgres-mvcc": ["Database", "Finance", "Reporting", "Requests", "Watch"],
  "warehouse-storage-pruning": ["Load", "Product", "Readers", "Snowflake", "Watch"],
  "distributed-systems": ["APIs", "App", "Live data", "Readers", "Standby copy"],
  "storage-choices": ["Apps", "Copy", "Reporting", "Requests", "Selling"],
  "iot-telemetry": ["Alerts", "Devices", "History", "Intake", "Log", "Serving"],
  "ecommerce-activity": ["Collect", "Daily", "Live", "Log", "Orders", "Serve", "Shoppers"],
  "two-year-backfill": ["Jobs", "Readers", "Source", "Storage"],
  "late-clickstream-events": ["Close", "Intake", "Processing", "Serving", "Storage", "Watch"],
  "late-clickstream-events-small": ["Close", "Intake", "Processing", "Serving", "Storage", "Watch"],
  "exactly-once-kafka-to-warehouse": ["Apps", "Kafka", "Load", "Relay", "Serving", "Warehouse", "Watch"],
  "exactly-once-kafka-to-warehouse-small": ["Apps", "Export", "Load", "Serving", "Warehouse", "Watch"],
  "duplicates-in-gold-table": ["Intake", "Landing", "Processing", "Reports", "Storage", "Watch"],
  "upstream-schema-change": ["Database", "Processing", "Source", "Transport", "Watch"],
  "revenue-table-quality-gate": ["Billing", "Build", "Gate", "Publish", "Read and watch", "Storage"],
  "product-analytics-model": ["Land", "Model", "Read", "Sources", "Storage"],
  "pipeline-observability-at-500": ["Consumers", "Pipelines", "Registry", "Storage", "Watch"],
  "slow-pipeline-incident": ["Consumers", "Processing", "Raw copy", "Source", "Storage", "Transport", "Watch"],
  "warehouse-bill-doubled": ["People", "Run", "Source", "Watch"],
  "customer-360": ["Analysts", "Load", "Publish", "Snowflake", "Support", "Watch"],
  "clarifying-questions-and-pushback": ["Checks", "Landed", "Load", "Managers", "Shops"],
  "back-of-envelope-sizing": ["Lake", "Live", "Product", "Riders", "Stream"],
  "spark-joins-and-aqe": ["Join", "Load", "Product", "Readers"],
  "data-profiling-observers": ["Jobs", "Product", "Readers", "Store"],
  "hyperloglog-distinct-counts": ["Events", "Jobs", "Product", "Readers", "Sketches"],
  "feature-stores-point-in-time": ["Checks", "Jobs", "Scoring", "Stores", "Stream"],
  "log-based-cdc": ["Capture", "Lake", "Readers", "Source"],
  "heavy-hitters-and-quantiles": ["Input", "Partitions", "Reduce", "Serving"],
  "olap-engines-clickhouse-druid-pinot": ["App", "ClickHouse", "Serve", "Stream"],
  "kafka-partition-sizing": ["Process", "Product", "Readers", "Stream"],
  "row-vs-columnar-formats": ["Convert", "Landing", "Product", "Readers"],
  "skew-and-late-data-detection": ["Jobs", "Product", "Published"],
  "constraint-enforcement": ["Readers", "Sources", "Store and load", "Writers"],
  "materialized-datasets": ["Jobs", "Product", "Readers", "Store"],
  "sorting-and-metadata-pruning": ["Jobs", "Product", "Readers", "Store"],
  "row-and-column-access": ["Database", "Jobs", "People"],
  "secrets-and-keyless-connections": ["Deploy", "Nightly load", "Secrets"],
  "partitioning-and-bucketing": ["Jobs", "Product", "Readers", "Stores"],
  "parquet-inside": ["Jobs", "Product", "Readers", "Stream", "Table"],
  "small-files-and-compaction": ["Health", "Ingest", "Readers", "Table"],
  "small-files-and-compaction-reads": ["Readers", "Table"],
  "object-block-local-storage": ["Apps", "Database", "Intake", "Nightly job"],
  "sql-execution-performance": ["Load", "Product", "Readers", "Reporting", "Watch"],
  "hudi-timeline-and-file-groups": ["App", "Readers", "Table", "Watch", "Writers"],
  "table-formats-compared": ["App", "Readers", "Results", "Table", "Watch", "Writer"],
  "transformation-layers": ["Daily run", "Loading", "Reports", "Ride app"],
};

it("opts in the listed boards and no other", () => {
  expect(tiered.filter((t) => t.endsOnNodes).map((t) => t.slug).sort()).toEqual(Object.keys(ONTO).sort());
});

describe.each(Object.keys(ONTO).flatMap((slug) => [false, true].map((narrow) => ({ slug, narrow }))))("$slug, narrow=$narrow", ({ slug, narrow }) => {
  const topic = tiered.find((t) => t.slug === slug) ?? arch[slug];

  it("keeps its titled groups", () => {
    expect(labelled(topic).sort()).toEqual(ONTO[slug]);
  });

  it("starts and ends every arrow on its own two nodes", () => {
    const { boxes, edges } = placeTiers(topic, narrow);
    const off = edges.flatMap(({ edge, points: p }) =>
      ([[edge.from, p[0]], [edge.to, p.at(-1)!]] as const)
        // 2 px is the layout's own clearance round a node.
        .filter(([id, [x, y]]) => x < boxes[id].x || x > boxes[id].x + boxes[id].w || y < boxes[id].y - 2 || y > boxes[id].y + boxes[id].h + 2)
        .map(([id]) => `${edge.from}>${edge.to} ends away from ${id}`),
    );
    expect(off).toEqual([]);
  });

  it("keeps every arrow on the board, clear of the line under it", () => {
    const { edges, height } = placeTiers(topic, narrow);
    expect(edges.filter(({ points: p }) => p.some(([, y]) => y > height - 4)).map(({ edge }) => `${edge.from}>${edge.to}`)).toEqual([]);
  });

  it("leaves a clear gap between unrelated runs on one line, so they cannot read as one", () => {
    const runs = placeTiers(topic, narrow).edges.flatMap(({ edge, points: p }) => p.slice(1).map((end, i) => ({ edge, ends: [p[i], end] })));
    expect(runs.length).toBeGreaterThan(0);
    const joined = runs.flatMap((a, i) =>
      runs.slice(i + 1).flatMap((b) => {
        // A fan out or fan in may share a run, only between arrows of one kind: a check never hangs off a data path.
        if (a.edge === b.edge || (a.edge.kind === b.edge.kind && (a.edge.from === b.edge.from || a.edge.to === b.edge.to))) return [];
        const hit = [0, 1].some((axis) => {
          const all = [...a.ends, ...b.ends];
          if (!all.every((q) => Math.abs(q[axis] - all[0][axis]) < 6)) return false;
          const [one, two] = [a.ends, b.ends].map((r) => r.map((q) => q[1 - axis]));
          return Math.max(Math.min(...one), Math.min(...two)) - Math.min(Math.max(...one), Math.max(...two)) < 12;
        });
        return hit ? [`${a.edge.from}>${a.edge.to} | ${b.edge.from}>${b.edge.to}`] : [];
      }),
    );
    expect(joined).toEqual([]);
  });

  it("runs no arrow through or against a group's title", () => {
    const { tiers, edges } = placeTiers(topic, narrow);
    const titled = tiers.filter((t) => t.label);
    expect(titled).toHaveLength(ONTO[slug].length);
    for (const { label, box, titleX } of titled) {
      // 13 px semibold on a 17 px line under 4 px of padding. Measured on the drawn boards, every title is at most 7 px
      // a letter plus 7 ("Copy" 32.5 px, "Managers" 62.6, "Standby copy" 87.2), and an arrow nearer than 5 px reads as
      // running into its first or last letter.
      const w = label!.length * 7 + 7;
      const left = box.x + (titleX ?? box.w / 2) - w / 2;
      expect(left >= box.x && left + w <= box.x + box.w, `${label} spills its group`).toBe(true);
      const clearance = { x: left - 5, y: box.y + 1, w: w + 10, h: 21 };
      for (const { edge, d } of edges) expect(walk(d).some((p) => inside(p, clearance)), `${edge.from}>${edge.to} strikes ${label}`).toBe(false);
    }
  });

  it("draws each title where the layout put it", () => {
    const board = render(<ProductionBoard topic={topic} />).getByTestId(narrow ? "board-narrow" : "board-wide");
    const placed = placeTiers(topic, narrow).tiers.filter((t) => t.label);
    expect([...board.querySelectorAll<HTMLElement>("[data-tier] > span")].map((s) => [s.textContent, s.style.left])).toEqual(placed.map((t) => [t.label, `${t.titleX}px`]));
  });
});

// Two readers of one store need two lines: a branch off the export path reads as the export feeding the check.
it.each([false, true])("partitioning-and-bucketing, narrow=%s: the check reads the database on its own line", (narrow) => {
  const { edges } = placeTiers(arch["partitioning-and-bucketing"], narrow);
  const [check, exported] = ["db>check", "db>export"].map((key) => edges.find(({ edge }) => `${edge.from}>${edge.to}` === key)!.points);
  expect(check[0]).not.toEqual(exported[0]);
});

describe("the tiers placement of the sample, by hand", () => {
  it("runs into a titled group and stops at the node when the topic opts in", () => {
    // "Processing" is one node wide with an arrow down its middle: untitled here, and refused below.
    const tiers = sample.tiers!.map((t) => (t.label === "Processing" ? { nodes: t.nodes } : t));
    const d = (key: string) => placeTiers({ ...sample, tiers, endsOnNodes: true }, false).edges.find(({ edge }) => `${edge.from}>${edge.to}` === key)!.d;
    // A node's clearance is 2 px over and under it, and 32 px each side of its icon's middle.
    expect(d("airflow>spark")).toBe("M665 118L665 194");
    expect(d("topic>spark")).toBe("M507 220L633 220");
    expect(() => placeTiers({ ...sample, endsOnNodes: true }, false)).toThrow("no clear place for the Processing title");
  });

  // Wide: 5 columns of 190 px, rows of 168 px, a 112 px node centred in its cell, 28 px of title above it.
  it("joins two tiers from border to border", () => {
    const d = (key: string) => placeTiers(sample, false).edges.find(({ edge }) => `${edge.from}>${edge.to}` === key)!.d;
    // Column 3's middle is 3*190+95. Airflow's box ends at 28+88+8; the next row starts at 168.
    expect(d("airflow>spark")).toBe("M665 124L665 168");
    // Row 1's icon middle is 168+28+24. Change stream ends 10 px past the node in column 2; Processing starts 10 px before column 3's.
    expect(d("topic>spark")).toBe("M541 220L599 220");
  });

  it("stacks the tiers in the declared order on a phone, all the same width", () => {
    const { tiers } = placeTiers(sample, true);
    expect(tiers.map((t) => t.label)).toEqual(["Sources", "Change stream", "Processing", "Lakehouse", "Serving", "Orchestration"]);
    for (const [i, { box }] of tiers.entries()) {
      expect([box.x, box.w]).toEqual([tiers[0].box.x, tiers[0].box.w]);
      if (i) expect(box.y).toBeGreaterThanOrEqual(tiers[i - 1].box.y + tiers[i - 1].box.h + 24);
    }
  });
});

it.each(tiered)("$slug: keeps every edge word off the nodes and off other wires", (topic) => {
  const { boxes, edges } = placeTiers(topic, false);
  for (const { edge, label } of edges) {
    if (!edge.label) continue;
    // 11 px mono, about 6.6 px a character.
    const w = edge.label.length * 6.6;
    const word = { x: label.anchor === "middle" ? label.x - w / 2 : label.anchor === "end" ? label.x - w : label.x, y: label.y - 9, w, h: 11 };
    for (const [id, box] of Object.entries(boxes)) expect(overlap(word, box), `${edge.label} on ${id}`).toBe(false);
    for (const other of edges) expect(walk(other.d).some((p) => inside(p, word)), `${edge.label} struck by ${other.edge.from}>${other.edge.to}`).toBe(false);
  }
});

// b and c share a cell, so every route into b runs over c.
it("names the board and the edge when no route is clear", () => {
  const node = (id: string, at: [number, number]) => ({ ...sample.nodes[0], id, at });
  const stuck: TopicArch = { ...sample, slug: "stuck", nodes: [node("a", [0, 0]), node("b", [1, 0]), node("c", [1, 0])], tiers: [{ nodes: ["a"] }, { nodes: ["b", "c"] }], edges: [{ from: "a", to: "b", kind: "data" }] };
  expect(() => placeTiers(stuck, false)).toThrow("stuck: no clear route from a to b");
});
describe("the tiers board", () => {
  const board = (id: "board-wide" | "board-narrow") => render(<ProductionBoard topic={sample} />).getByTestId(id);

  it.each(["board-wide", "board-narrow"] as const)("%s: a titled dashed group per tier, large icons, no box round a node", (id) => {
    const drawing = board(id);
    const groups = [...drawing.querySelectorAll("[data-tier]")];
    expect(groups.map((g) => g.textContent)).toEqual(labelled(sample));
    for (const group of groups) expect(group.className).toContain("border-dashed");
    const buttons = within(drawing).getAllByRole("button");
    expect(buttons).toHaveLength(sample.nodes.length);
    for (const button of buttons) {
      expect(button.className.split(" ")).not.toContain("border");
      expect(Number(button.querySelector("[data-icon]")!.getAttribute("height"))).toBeGreaterThanOrEqual(id === "board-wide" ? 48 : 36);
    }
    expect(drawing.querySelectorAll("path[data-wire]")).toHaveLength(sample.edges.length);
    expect(drawing.querySelectorAll("path[data-head]")).toHaveLength(sample.edges.length);
    expect(drawing.querySelectorAll("circle[data-schedule]")).toHaveLength(1);
  });

  it("shows a node's job on focus and keeps it after a tap", () => {
    const drawing = within(board("board-narrow"));
    const spark = drawing.getByRole("button", { name: "Spark, stream job" });
    const job = sample.nodes.find((n) => n.id === "spark")!.job;
    fireEvent.focus(spark);
    expect(drawing.getByRole("status").textContent).toContain(job);
    fireEvent.blur(spark);
    fireEvent.click(spark);
    expect(drawing.getByRole("status").textContent).toContain(job);
    expect(spark.getAttribute("aria-pressed")).toBe("true");
  });

  it("draws edge words on the wide board only", () => {
    expect([...board("board-wide").querySelectorAll("[data-edge-label]")].map((l) => l.textContent)).toEqual(["read"]);
    cleanup();
    expect(board("board-narrow").querySelectorAll("[data-edge-label]")).toHaveLength(0);
  });

  it("leaves a tier without a title unboxed", () => {
    const loose = { ...sample, tiers: [{ nodes: sample.tiers![0].nodes }, ...sample.tiers!.slice(1)] };
    const drawing = render(<ProductionBoard topic={loose} />).getByTestId("board-wide");
    expect([...drawing.querySelectorAll("[data-tier]")].map((g) => g.textContent)).toEqual(labelled(loose));
  });

  it("refuses a node that no tier names", () => {
    expect(() => placeTiers({ ...sample, tiers: sample.tiers!.slice(1) }, false)).toThrow(/api/);
  });

  it("leaves a topic without tiers as it was: threads and tiles, no group", () => {
    const { getByTestId } = render(<ProductionBoard topic={arch["errors-and-replay"]} />);
    const drawing = getByTestId("board-wide");
    expect(drawing.querySelectorAll("[data-tier]")).toHaveLength(0);
    expect(drawing.querySelectorAll("path[data-thread]")).toHaveLength(arch["errors-and-replay"].edges.length);
    expect(within(drawing).getAllByRole("button")[0].className.split(" ")).toContain("border");
  });
});

