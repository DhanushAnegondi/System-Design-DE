// The board audit lever (open item 2): hand-drawn routes pin each geometry rule, so a number the audit prints can be
// trusted. Coordinates are small whole numbers on purpose; every expected value is read off the drawing in the comment.
import { describe, expect, it } from "vitest";
import { place, placeTiers } from "@/components/preview/layout";
import { arch } from "@/content/arch";
import { small as late } from "@/content/arch/late-clickstream-events";
import { small as warehouse } from "@/content/arch/exactly-once-kafka-to-warehouse";
import { switchBoard as migration } from "@/content/arch/warehouse-migration-cutover";
import { nightlyCheck } from "@/content/arch/windows-and-stream-joins";
import { readBoard } from "@/content/arch/small-files-and-compaction";
import { reportingBoard } from "@/content/arch/full-and-incremental-loads";
import type { TopicArch } from "@/content/arch/types";
import { type Pt, type Route, auditTopic, crossings, fanOutShared, finalRun, flatten, length, nearHeads, sharedHeads, strikes } from "../../scripts/board-audit";

const route = (from: string, to: string, points: Pt[], kind = "data"): Route => ({ name: `${from}>${to}`, from, to, kind, points });
const names = (pairs: { a: string; b: string }[]) => pairs.map(({ a, b }) => `${a} | ${b}`);

describe("sharedHeads: two edges into one node whose last runs overlap or end on one point", () => {
  it("flags a pair that share the final run (one arrowhead for two inputs)", () => {
    // a comes from the left, b from the right; both turn down at x=50 and run to y=100 into n.
    const a = route("a", "n", [[0, 10], [50, 10], [50, 100]]);
    const b = route("b", "n", [[100, 10], [50, 10], [50, 100]]);
    expect(names(sharedHeads([a, b]))).toEqual(["a>n | b>n"]);
  });

  it("flags a pair that end on one point from opposite sides (runs only touch)", () => {
    const a = route("a", "n", [[0, 100], [50, 100]]);
    const b = route("b", "n", [[100, 100], [50, 100]]);
    expect(names(sharedHeads([a, b]))).toEqual(["a>n | b>n"]);
  });

  it("passes a pair that end on distinct points, 20 px apart", () => {
    const a = route("a", "n", [[0, 10], [40, 10], [40, 100]]);
    const b = route("b", "n", [[100, 10], [60, 10], [60, 100]]);
    expect(sharedHeads([a, b])).toEqual([]);
  });

  it("flags tips closer than an arrowhead is wide (8 px) even on two lines", () => {
    const a = route("a", "n", [[0, 10], [40, 10], [40, 100]]);
    const b = route("b", "n", [[100, 10], [46, 10], [46, 100]]);
    expect(names(sharedHeads([a, b]))).toEqual(["a>n | b>n"]);
  });

  it("ignores edges into different nodes, and a fan out", () => {
    const a = route("a", "n", [[50, 10], [50, 100]]);
    const b = route("b", "m", [[50, 10], [50, 100]]);
    expect(sharedHeads([a, b])).toEqual([]);
    const out1 = route("s", "n", [[50, 10], [50, 100]]);
    const out2 = route("s", "m", [[50, 10], [50, 60], [90, 60]]);
    expect(sharedHeads([out1, out2])).toEqual([]);
  });
});

describe("nearHeads: separate arrowheads 8 to under 12 px apart (G8 at 390 drew two 10 px apart)", () => {
  it("flags tips 10 px apart on two lines, and neither flag fires 20 px or more apart", () => {
    const a = route("a", "n", [[0, 10], [40, 10], [40, 100]]);
    const ten = route("b", "n", [[100, 10], [50, 10], [50, 100]]);
    const twenty = route("c", "n", [[100, 10], [70, 10], [70, 100]]);
    expect(names(nearHeads([a, ten, twenty]))).toEqual(["a>n | b>n"]);
    expect(sharedHeads([a, ten, twenty])).toEqual([]);
  });

  it("passes tips exactly 12 px apart and flags 11", () => {
    const a = route("a", "n", [[0, 10], [40, 10], [40, 100]]);
    expect(nearHeads([a, route("b", "n", [[100, 10], [52, 10], [52, 100]])])).toEqual([]);
    expect(names(nearHeads([a, route("b", "n", [[100, 10], [51, 10], [51, 100]])]))).toEqual(["a>n | b>n"]);
  });

  it("leaves a pair that already share a head to sharedHeads", () => {
    const a = route("a", "n", [[0, 100], [50, 100]]);
    const b = route("b", "n", [[100, 100], [50, 100]]);
    expect(nearHeads([a, b])).toEqual([]);
  });
});

describe("fanOutShared: two edges out of one node that share a first run", () => {
  it("flags a shared trunk and passes edges that leave in different directions", () => {
    const one = route("s", "n", [[50, 10], [50, 100]]);
    const two = route("s", "m", [[50, 10], [50, 60], [90, 60]]);
    expect(names(fanOutShared([one, two]))).toEqual(["s>n | s>m"]);
    const side = route("s", "k", [[50, 10], [90, 10]]);
    expect(fanOutShared([one, side])).toEqual([]);
  });
});

describe("crossings: proper intersections only", () => {
  it("counts a plus sign once", () => {
    const h = route("a", "b", [[0, 50], [100, 50]]);
    const v = route("c", "d", [[50, 0], [50, 100]]);
    expect(names(crossings([h, v]))).toEqual(["a>b | c>d"]);
  });

  it("does not count a T: the upright stops on the level run", () => {
    const h = route("a", "b", [[0, 50], [100, 50]]);
    const v = route("c", "d", [[50, 0], [50, 50]]);
    expect(crossings([h, v])).toEqual([]);
  });

  it("does not count a shared run or a shared corner", () => {
    const one = route("a", "b", [[0, 50], [100, 50]]);
    const two = route("c", "d", [[40, 50], [140, 50]]);
    expect(crossings([one, two])).toEqual([]);
    const l1 = route("a", "b", [[0, 0], [50, 0], [50, 50]]);
    const l2 = route("c", "d", [[100, 0], [50, 0], [50, 50]]);
    expect(crossings([l1, l2])).toEqual([]);
  });

  it("counts a slanted sampled curve across a run", () => {
    const h = route("a", "b", [[0, 50], [100, 50]]);
    const s = route("c", "d", [[20, 0], [80, 100]]);
    expect(names(crossings([h, s]))).toEqual(["a>b | c>d"]);
  });
});

describe("strikes: a run through a node box that is not its end, or a title's box", () => {
  const boxes = { a: { x: 0, y: 0, w: 20, h: 20 }, mid: { x: 40, y: 0, w: 20, h: 20 }, z: { x: 80, y: 0, w: 20, h: 20 } };
  const titles = [{ label: "Watch", box: { x: 0, y: 40, w: 100, h: 20 } }];

  it("flags a run through a third node and passes one that stops on its own", () => {
    const through = route("a", "z", [[20, 10], [80, 10]]);
    expect(strikes([through], boxes, [])).toEqual([{ edge: "a>z", target: "node:mid" }]);
    const own = route("a", "mid", [[20, 10], [40, 10]]);
    expect(strikes([own], boxes, [])).toEqual([]);
  });

  it("flags a run through a title box and passes one that grazes its edge", () => {
    const over = route("a", "z", [[10, 20], [10, 50], [90, 50], [90, 20]]);
    expect(strikes([over], boxes, titles)).toEqual([{ edge: "a>z", target: "title:Watch" }]);
    const graze = route("a", "z", [[10, 20], [10, 40], [90, 40], [90, 20]]);
    expect(strikes([graze], boxes, titles)).toEqual([]);
  });
});

describe("flatten and length", () => {
  it("keeps a straight cubic's ends and makes its last 16 px the final run", () => {
    // Control points at thirds make x(t) = 100 t, so the point 16 px from the end is x = 84.
    const points = flatten([[0, 0], [100 / 3, 0], [200 / 3, 0], [100, 0]]);
    expect(points[0]).toEqual([0, 0]);
    expect(points.at(-1)).toEqual([100, 0]);
    expect(finalRun(points)[0][0]).toBeCloseTo(84, 2);
    expect(finalRun(points)[1]).toEqual([100, 0]);
    expect(length(points)).toBeCloseTo(100, 6);
  });

  it("sums the runs of a polyline", () => {
    expect(length([[0, 0], [30, 0], [30, 40]])).toBe(70);
  });
});

// The index plus the page-tab boards that no index entry holds (the first five are also placed by arch-tiers.test.tsx).
const topics = [...Object.values(arch), late, warehouse, migration, nightlyCheck, readBoard, reportingBoard] as TopicArch[];

describe("every board: each edge into a node shows its own arrowhead (open item 2)", () => {
  it.each([false, true])("no shared head on any board, narrow=%s", (narrow) => {
    const shared = topics.flatMap((topic) => {
      const found = auditTopic(topic, narrow, { place, placeTiers });
      return [...(found.threw ? [`${topic.slug}: ${found.threw}`] : []), ...found.sharedHeads.map((p) => `${topic.slug}: ${p.a} + ${p.b} (into ${p.node}, ${p.why})`)];
    });
    expect(shared).toEqual([]);
  });
});

describe("every board: two arrowheads into one node read as two inputs (open item 3)", () => {
  // An arrowhead is 8 px wide: tips 12 px apart leave 4 px of air between two side by side (G8 drew two 10 px apart).
  it.each([false, true])("no two tips into one node under 12 px apart, narrow=%s", (narrow) => {
    const near = topics.flatMap((topic) => auditTopic(topic, narrow, { place, placeTiers }).nearHeads.map((p) => `${topic.slug}: ${p.a} + ${p.b}`));
    expect(near).toEqual([]);
  });
});

// A ratchet with no exception: every board is crossing-free at both widths and strikes nothing. The last one,
// full-and-incremental-loads (db>repl crossed wh>report at both widths, annealing never beat one crossing), is closed
// by its "Reporting" tab (DL-48; results/open-fixes/item3/boards-b.md).
type Counts = { slug: string; wide: number; narrow: number; strikes: number };

/** The boards that cross or strike: the board and what it has. */
const ratchetFailures = (rows: Counts[]) =>
  rows.flatMap(({ slug, wide, narrow, strikes }) => (wide === 0 && narrow === 0 && strikes === 0 ? [] : `${slug}: ${wide} ${narrow} strikes ${strikes}, allowed 0 0 strikes 0`));

describe("every board: crossings and strikes never rise (open item 2 ratchet, closed at zero by item 3)", () => {
  const found = topics.map((topic) => ({ topic, wide: auditTopic(topic, false, { place, placeTiers }), narrow: auditTopic(topic, true, { place, placeTiers }) }));

  it("no board crosses two arrows or strikes a node or title", () => {
    const rows = found.map(({ topic, wide, narrow }) => ({ slug: topic.slug, wide: wide.crossings.length, narrow: narrow.crossings.length, strikes: wide.strikes.length + narrow.strikes.length }));
    expect(ratchetFailures(rows)).toEqual([]);
  });

  it("the production board and the reporting tab of full-and-incremental-loads each draw their arrows crossing-free", () => {
    for (const slug of ["full-and-incremental-loads", "full-and-incremental-loads-reporting"]) {
      const { wide, narrow } = found.find(({ topic }) => topic.slug === slug)!;
      expect([slug, wide.crossings, narrow.crossings]).toEqual([slug, [], []]);
      expect(wide.routes, slug).toBeGreaterThan(0);
    }
  });

  it("the ratchet names every fixed board that crosses again, at the baseline's counts (item 2 baseline.json)", () => {
    // Counts [wide, narrow] from results/open-fixes/item2/baseline.json, before the fixes of items 2 and 3.
    const baseline = { "windows-and-stream-joins": [1, 1], "partitioning-and-bucketing": [5, 6], "row-and-column-access": [5, 5], "small-files-and-compaction": [0, 1], "spark-batch-shuffle": [2, 1] };
    const rows = Object.entries(baseline).map(([slug, [wide, narrow]]) => ({ slug, wide, narrow, strikes: 0 }));
    expect(ratchetFailures(rows)).toEqual([
      "windows-and-stream-joins: 1 1 strikes 0, allowed 0 0 strikes 0",
      "partitioning-and-bucketing: 5 6 strikes 0, allowed 0 0 strikes 0",
      "row-and-column-access: 5 5 strikes 0, allowed 0 0 strikes 0",
      "small-files-and-compaction: 0 1 strikes 0, allowed 0 0 strikes 0",
      "spark-batch-shuffle: 2 1 strikes 0, allowed 0 0 strikes 0",
    ]);
  });

  it("a strike alone fails the ratchet, and so does one crossing at one width", () => {
    expect(ratchetFailures([{ slug: "any", wide: 0, narrow: 0, strikes: 1 }])).toHaveLength(1);
    expect(ratchetFailures([{ slug: "full-and-incremental-loads", wide: 0, narrow: 1, strikes: 0 }])).toHaveLength(1);
  });
});

describe("auditTopic on the real layout", () => {
  const node = (id: string, at: [number, number]) => ({ id, icon: "kafka", name: id, role: "r", job: "j", at, cards: [] }) as TopicArch["nodes"][number];
  const base = { slug: "t", workflow: [], nodes: [node("a", [0, 0]), node("b", [1, 0]), node("c", [1, 0])], edges: [{ from: "a", to: "b", kind: "data" }] } as TopicArch;

  it("records the layout's throw instead of routes", () => {
    const stuck = { ...base, tiers: [{ nodes: ["a"] }, { nodes: ["b", "c"] }] } as TopicArch;
    const result = auditTopic(stuck, false, { place, placeTiers });
    expect(result.threw).toBe("t: no clear route from a to b");
    expect(result.routes).toBe(0);
  });

  it("routes a curve board and a tiers board, one route per edge", () => {
    const two = { ...base, nodes: [node("a", [0, 0]), node("b", [1, 0])] } as TopicArch;
    expect(auditTopic(two, false, { place, placeTiers }).routes).toBe(1);
    const tiered = { ...two, tiers: [{ label: "A", nodes: ["a"] }, { label: "B", nodes: ["b"] }] } as TopicArch;
    expect(auditTopic(tiered, true, { place, placeTiers }).routes).toBe(1);
  });
});
