// Audits every architecture board's routes (open item 2). Per board and width it records: routes or the layout's
// throw; shared heads (two edges into one node that show one arrowhead); fan outs that share a first run (allowed
// today, counted apart); crossings; strikes (a run through a third node or a group's title); total route length.
//
// cd site && node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/board-audit.ts <outDir> [name]
//   writes <outDir>/<name>.json and <name>.md (name defaults to "audit"); with no outDir it only prints the totals.
// layout.ts keeps `crosses`, `along` and `runs` private and open item 2 may not edit it, so the geometry here is the
// definitions of tests/component/arch-tiers.test.tsx (`along`, title clearance) with a proper-intersection test added.
// Importing this file only loads the geometry; main() registers the "@/" and ".ts" hooks and loads the layout itself.
import { mkdirSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { place, placeTiers } from "../src/components/preview/layout";
import type { TopicArch } from "../src/content/arch/types";

export type Pt = [number, number];
export type Box = { x: number; y: number; w: number; h: number };
export type Route = { name: string; from: string; to: string; kind: string; points: Pt[] };
export type Pair = { a: string; b: string; node?: string; why?: "run" | "tip" };
export type Strike = { edge: string; target: string };
export type BoardAudit = { routes: number; threw: string | null; sharedHeads: Pair[]; nearHeads: Pair[]; fanOutShared: Pair[]; crossings: Pair[]; strikes: Strike[]; length: number };

/** An arrowhead is 9 px long and 8 px wide (`HEAD` in proto/thread/geometry.ts): tips nearer than this read as one. */
const TIP = 8;
const NEAR = 12;
/** Two runs count as one line within 6 px across, as `along` in layout.ts and arch-tiers.test.tsx. */
const LINE = 6;
/** A curve's last stretch is treated as one straight final run of this length. */
const TAIL = 16;

const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const length = (points: Pt[]) => points.slice(1).reduce((sum, p, i) => sum + dist(points[i], p), 0);

/** A cubic as a polyline whose last run is the curve's last `TAIL` px; the rest is `steps` even steps in t. */
export function flatten(c: [Pt, Pt, Pt, Pt], steps = 24): Pt[] {
  const at = (t: number) => [0, 1].map((i) => (1 - t) ** 3 * c[0][i] + 3 * (1 - t) ** 2 * t * c[1][i] + 3 * (1 - t) * t * t * c[2][i] + t ** 3 * c[3][i]) as Pt;
  const pts = Array.from({ length: steps + 1 }, (_, i) => at(i / steps));
  let left = TAIL;
  let i = pts.length - 1;
  while (i > 0 && dist(pts[i - 1], pts[i]) < left) left -= dist(pts[i - 1], pts[i--]);
  if (i === 0) return [pts[0], pts.at(-1)!];
  const [p, q] = [pts[i - 1], pts[i]];
  const k = left / dist(p, q);
  const cut = [q[0] + (p[0] - q[0]) * k, q[1] + (p[1] - q[1]) * k].map((v) => Math.round(v * 1000) / 1000) as Pt;
  return [...pts.slice(0, i), cut, pts.at(-1)!];
}

const runsOf = (points: Pt[]) => points.slice(1).map((p, i): [Pt, Pt] => [points[i], p]);
export const finalRun = (points: Pt[]): [Pt, Pt] => [points.at(-2)!, points.at(-1)!];
const firstRun = (points: Pt[]): [Pt, Pt] => [points[0], points[1]];

/** How far two level or upright runs overlap along their shared line; -Infinity when they lie on two lines. */
function overlap(a: [Pt, Pt], b: [Pt, Pt]) {
  return Math.max(
    ...[0, 1].map((axis) => {
      const o = 1 - axis;
      if (![...a, ...b].every((q) => Math.abs(q[axis] - a[0][axis]) < LINE)) return -Infinity;
      return Math.min(Math.max(a[0][o], a[1][o]), Math.max(b[0][o], b[1][o])) - Math.max(Math.min(a[0][o], a[1][o]), Math.min(b[0][o], b[1][o]));
    }),
  );
}

const pairs = <T>(all: T[], keep: (a: T, b: T) => Pair | undefined) => all.flatMap((a, i) => all.slice(i + 1).flatMap((b) => keep(a, b) ?? []));

/** Two edges into one node whose last runs overlap (more than 1 px) or whose tips lie closer than an arrowhead is wide. */
export const sharedHeads = (routes: Route[]) =>
  pairs(routes, (a, b) => {
    if (a.to !== b.to) return;
    const run = overlap(finalRun(a.points), finalRun(b.points)) > 1;
    if (run || dist(a.points.at(-1)!, b.points.at(-1)!) < TIP) return { a: a.name, b: b.name, node: a.to, why: run ? "run" : "tip" };
  });

/** Not shared, but the tips lie 8 to under 12 px apart: two heads that touch or nearly do (a review read 10 px as one doubled arrow). */
export const nearHeads = (routes: Route[]) =>
  pairs(routes, (a, b) => {
    if (a.to !== b.to) return;
    const gap = dist(a.points.at(-1)!, b.points.at(-1)!);
    return gap >= TIP && gap < NEAR && overlap(finalRun(a.points), finalRun(b.points)) <= 1 ? { a: a.name, b: b.name, node: a.to } : undefined;
  });

/** Two edges out of one node whose first runs overlap: one trunk that splits. Allowed today. */
export const fanOutShared = (routes: Route[]) =>
  pairs(routes, (a, b) => (a.from === b.from && overlap(firstRun(a.points), firstRun(b.points)) > 1 ? { a: a.name, b: b.name, node: a.from } : undefined));

const sign = (v: number) => (Math.abs(v) < 1e-9 ? 0 : Math.sign(v));
const turn = (p: Pt, q: Pt, r: Pt) => sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
/** The two runs cross at one point inside both. A touch, a T, a shared corner and a shared run are not crossings. */
const crossAt = ([a, b]: [Pt, Pt], [c, d]: [Pt, Pt]) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;

export const crossings = (routes: Route[]) =>
  pairs(routes, (a, b) => (runsOf(a.points).some((r) => runsOf(b.points).some((s) => crossAt(r, s))) ? { a: a.name, b: b.name } : undefined));

/** Whether a run passes through the inside of the box (liang-barsky, open box: lying on its border is not inside). */
function through([a, b]: [Pt, Pt], box: Box) {
  const d = [b[0] - a[0], b[1] - a[1]];
  const p = [-d[0], d[0], -d[1], d[1]];
  const q = [a[0] - box.x, box.x + box.w - a[0], a[1] - box.y, box.y + box.h - a[1]];
  let [t0, t1] = [0, 1];
  for (const [i, pi] of p.entries()) {
    if (pi === 0) {
      if (q[i] <= 0) return false;
      continue;
    }
    const r = q[i] / pi;
    if (pi < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
  }
  return t1 - t0 > 1e-9;
}

/** A run through a node box that is not its end, or through a title's clearance box. */
export function strikes(routes: Route[], boxes: Record<string, Box>, titles: { label: string; box: Box }[]): Strike[] {
  return routes.flatMap((r) => {
    const targets = [
      ...Object.entries(boxes).filter(([id]) => id !== r.from && id !== r.to).map(([id, box]) => ({ target: `node:${id}`, box })),
      ...titles.map(({ label, box }) => ({ target: `title:${label}`, box })),
    ];
    return targets.filter(({ box }) => runsOf(r.points).some((run) => through(run, box))).map(({ target }) => ({ edge: r.name, target }));
  });
}

/** The strike box of a title, as the arch-tiers test draws it: 7 px a letter plus 7, 5 px clear each side, 21 px tall. */
function titleBoxes(tiers: { label?: string; box: Box; titleX?: number }[]) {
  return tiers
    .filter((t) => t.label)
    .map(({ label, box, titleX }) => {
      const w = label!.length * 7 + 7;
      const left = box.x + (titleX ?? box.w / 2) - w / 2;
      return { label: label!, box: { x: left - 5, y: box.y + 1, w: w + 10, h: 21 } };
    });
}

type Layout = { place: typeof place; placeTiers: typeof placeTiers };

/** One board at one width: its routes (or the layout's throw), then the five findings. */
export function auditTopic(topic: TopicArch, narrow: boolean, layout: Layout): BoardAudit {
  let routes: Route[];
  let boxes: Record<string, Box>;
  let titles: { label: string; box: Box }[] = [];
  try {
    const as = (edge: TopicArch["edges"][number], points: Pt[]): Route => ({ name: `${edge.from}>${edge.to}`, from: edge.from, to: edge.to, kind: edge.kind, points });
    if (topic.tiers) {
      const placed = layout.placeTiers(topic, narrow);
      routes = placed.edges.map(({ edge, points }) => as(edge, points));
      boxes = placed.boxes;
      titles = titleBoxes(placed.tiers);
    } else {
      const placed = layout.place(topic, narrow);
      routes = placed.edges.map(({ edge, curve }) => as(edge, flatten(curve)));
      boxes = placed.boxes;
    }
  } catch (error) {
    return { routes: 0, threw: (error as Error).message, sharedHeads: [], nearHeads: [], fanOutShared: [], crossings: [], strikes: [], length: 0 };
  }
  return {
    routes: routes.length,
    threw: null,
    sharedHeads: sharedHeads(routes),
    nearHeads: nearHeads(routes),
    fanOutShared: fanOutShared(routes),
    crossings: crossings(routes),
    strikes: strikes(routes, boxes, titles),
    length: Math.round(routes.reduce((sum, r) => sum + length(r.points), 0)),
  };
}

type Row = { slug: string; drawing: "tiers" | "curves"; endsOnNodes: boolean; extra: boolean; wide: BoardAudit; narrow: BoardAudit };
type Totals = { boards: number; routes: number; throws: number; boardsWithSharedHeads: number; sharedHeads: number; nearHeads: number; fanOutShared: number; crossings: number; strikes: number; length: number };
export type Report = { boards: Row[]; totals: { wide: Totals; narrow: Totals } };

export function report(topics: { topic: TopicArch; extra: boolean }[], layout: Layout): Report {
  const boards = topics.map(({ topic, extra }): Row => ({
    slug: topic.slug,
    drawing: topic.tiers ? "tiers" : "curves",
    endsOnNodes: !!topic.endsOnNodes,
    extra,
    wide: auditTopic(topic, false, layout),
    narrow: auditTopic(topic, true, layout),
  }));
  const total = (width: "wide" | "narrow"): Totals => {
    const all = boards.map((b) => b[width]);
    const sum = (f: (a: BoardAudit) => number) => all.reduce((s, a) => s + f(a), 0);
    return {
      boards: all.length,
      routes: sum((a) => a.routes),
      throws: sum((a) => (a.threw ? 1 : 0)),
      boardsWithSharedHeads: sum((a) => (a.sharedHeads.length ? 1 : 0)),
      sharedHeads: sum((a) => a.sharedHeads.length),
      nearHeads: sum((a) => a.nearHeads.length),
      fanOutShared: sum((a) => a.fanOutShared.length),
      crossings: sum((a) => a.crossings.length),
      strikes: sum((a) => a.strikes.length),
      length: sum((a) => a.length),
    };
  };
  return { boards, totals: { wide: total("wide"), narrow: total("narrow") } };
}

export function toMarkdown({ boards, totals }: Report, name: string) {
  const pair = (p: Pair) => `${p.a} + ${p.b}${p.why ? ` (into ${p.node}, ${p.why})` : ""}`;
  const cell = (items: string[]) => (items.length ? items.join("<br>") : "none");
  const head = "| width | boards | routes | throws | boards with shared heads | shared heads | near heads | fan-out shared (allowed) | crossings | strikes | route length px |\n|---|---|---|---|---|---|---|---|---|---|---|";
  const line = (w: "wide" | "narrow") => {
    const t = totals[w];
    return `| ${w} (${w === "wide" ? "narrow=false, 1440" : "narrow=true, 390"}) | ${t.boards} | ${t.routes} | ${t.throws} | ${t.boardsWithSharedHeads} | ${t.sharedHeads} | ${t.nearHeads} | ${t.fanOutShared} | ${t.crossings} | ${t.strikes} | ${t.length} |`;
  };
  const quiet = (a: BoardAudit) => !a.threw && !a.sharedHeads.length && !a.nearHeads.length && !a.crossings.length && !a.strikes.length;
  const rows = boards.flatMap((b) =>
    (["wide", "narrow"] as const).flatMap((w) => {
      const a = b[w];
      if (quiet(a)) return [];
      return `| ${b.slug}${b.extra ? " (page tab)" : ""} | ${b.drawing}${b.endsOnNodes ? ", ends on nodes" : ""} | ${w} | ${cell(a.sharedHeads.map(pair))} | ${cell(a.nearHeads.map(pair))} | ${cell(a.crossings.map(pair))} | ${cell(a.strikes.map((s) => `${s.edge} through ${s.target}`))} | ${a.threw ?? "none"} |`;
    }),
  );
  const clean = boards.filter((b) => [b.wide, b.narrow].every(quiet)).length;
  return [
    `# Board audit: ${name}`,
    "",
    "Rerun: `cd site && node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/board-audit.ts <outDir> <name>`.",
    "Shared head: two edges into one node whose last runs overlap, or whose tips are under 8 px apart (`run` or `tip`). Near head: tips 8 to under 12 px apart, not shared.",
    "",
    "## Totals",
    "",
    head,
    line("wide"),
    line("narrow"),
    "",
    "## Findings",
    "",
    "| board | drawing | width | shared heads | near heads | crossings | strikes | throws |",
    "|---|---|---|---|---|---|---|---|",
    ...rows,
    "",
    `Boards with no finding at either width: ${clean} of ${boards.length}.`,
    "",
  ].join("\n");
}

async function main() {
  const src = fileURLToPath(new URL("../src/", import.meta.url));
  // Node runs the TypeScript itself but wants file extensions and knows no "@/" alias (as scripts/check-data.ts).
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith("@/")) return next(pathToFileURL(join(src, `${specifier.slice(2)}.ts`)).href, context);
      const bare = specifier.startsWith(".") && context.parentURL?.endsWith(".ts") && !/\.\w+$/.test(specifier);
      return next(bare ? `${specifier}.ts` : specifier, context);
    },
  });
  const load = (file: string) => import(pathToFileURL(join(src, `${file}.ts`)).href);
  const [layout, { arch }, late, warehouse, migration, windows, files, loads] = await Promise.all([
    load("components/preview/layout"),
    load("content/arch/index"),
    load("content/arch/late-clickstream-events"),
    load("content/arch/exactly-once-kafka-to-warehouse"),
    load("content/arch/warehouse-migration-cutover"),
    load("content/arch/windows-and-stream-joins"),
    load("content/arch/small-files-and-compaction"),
    load("content/arch/full-and-incremental-loads"),
  ]);
  // A page's extra board is its own tab, not in the index; it still has to place and route (as arch-tiers.test.tsx).
  const topics = [
    ...(Object.values(arch) as TopicArch[]).map((topic) => ({ topic, extra: false })),
    ...[late.small, warehouse.small, migration.switchBoard, windows.nightlyCheck, files.readBoard, loads.reportingBoard].map((topic: TopicArch) => ({ topic, extra: true })),
  ];
  const result = report(topics, layout);
  const [outDir, name = "audit"] = process.argv.slice(2);
  if (outDir) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, `${name}.json`), `${JSON.stringify(result, null, 2)}\n`);
    writeFileSync(join(outDir, `${name}.md`), toMarkdown(result, name));
  }
  console.log(JSON.stringify(result.totals, null, 2));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
