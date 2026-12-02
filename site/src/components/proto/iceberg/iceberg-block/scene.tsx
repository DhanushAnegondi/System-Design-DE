// The drawing: five slabs, the files on them, the references between them and the layer labels
// (Iceberg Table Inside Out.html:176-303). One frame of one camera and one moment of the step clock.
import { bow } from "@/components/proto/thread/geometry";
import type { ComponentProps } from "react";
import { duration } from "@/lib/motion";
import { Box, mix } from "./box";
import { itemTitle } from "./cards";
import { type BlockItem, type BlockKind, type BlockModel, type Edge, type ItemState, STATE_WORDS } from "./model";
import { progress } from "./motion";
import {
  type Angles,
  bezier,
  camera,
  type Camera,
  curve,
  dot,
  HALF,
  ITEM_H,
  project,
  rowLift,
  type Vec,
  zBase,
  zTop,
} from "./projection";

// Step clock: new files drop in layer by layer from the data up, then the pointer swaps. A read goes down
// one layer at a time.
const LAYER_PITCH = 400;
const LINK_MS = 550;
const READ_PITCH = duration.scanPitch;

export function stepLength(model: BlockModel) {
  if (model.readLevels.length) return model.readLevels.length * READ_PITCH + duration.enter;
  return swapStart(model) + duration.enter;
}

const freshLayers = (model: BlockModel) => [...new Set(model.items.filter((i) => i.fresh).map((i) => i.layer))].sort();
const swapStart = (model: BlockModel) => freshLayers(model).length * LAYER_PITCH;

const tone = (name: string) => ({ top: `var(--state-${name}-top)`, side: `var(--state-${name}-side)`, edge: `var(--state-${name}-stroke)` });
const PALETTE: Record<ItemState, { top: string; side: string; edge: string }> = {
  normal: tone("normal"),
  current: tone("current"),
  write: tone("write"),
  dead: tone("dead"),
  // Outlined: --state-read is ink in light, and an ink fill cannot be told from the near black write.
  read: { top: "var(--ground)", side: mix("var(--state-read)", 16, "var(--ground)"), edge: "var(--state-read)" },
};
const SLAB_EDGE = mix("var(--accent)", 34, "var(--ground)");

const layersOf = (table: string) => [
  { name: "data/", sub: "parquet files" },
  { name: "manifests", sub: "<uuid>-m<N>.avro · file list + stats" },
  { name: "manifest lists", sub: "snap-<id>-<n>-<uuid>.avro · one per snapshot" },
  { name: "metadata/", sub: "<V>-<uuid>.metadata.json" },
  { name: "catalog", sub: `${table} → current metadata` },
];

const KIND_WORDS: Record<BlockKind, string> = {
  data: "data file",
  manifest: "manifest file",
  "manifest-list": "manifest list file",
  metadata: "metadata file",
  catalog: "catalog",
};

type Link = { key: string; from: Vec; to: Vec; kind: "write" | "read" | "pointer"; drawn: number };

function Connector({ cam, link, visible }: { cam: Camera; link: Link; visible: number }) {
  // A write is drawn from the file up to what references it; a read and the pointer go down.
  const path = link.kind === "write" ? curve(link.to, link.from) : curve(link.from, link.to);
  const points = path.map((p) => project(cam, ...p));
  const side = bow(points[0][0], points[3][0]);
  const [a, b, c, d] = points.map(([x, y], i) => `${(i === 1 || i === 2 ? x + side : x).toFixed(1)} ${y.toFixed(1)}`);
  const colour = link.kind === "read" ? "var(--state-read)" : "var(--state-write)";
  const head = link.drawn > 0.02 && link.drawn < 0.98 ? project(cam, ...bezier(path, link.drawn)) : null;
  return (
    <g data-link={link.kind} opacity={(visible * (link.kind === "pointer" ? 0.9 : 0.8)).toFixed(2)}>
      <path
        d={`M${a} C${b} ${c} ${d}`}
        fill="none"
        strokeWidth={link.kind === "pointer" ? 1.6 : 1.4}
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray="1 1"
        strokeDashoffset={(1 - link.drawn).toFixed(3)}
        style={{ stroke: colour }}
      />
      {head && <circle cx={head[0].toFixed(1)} cy={head[1].toFixed(1)} r={3.2} style={{ fill: colour }} />}
    </g>
  );
}

export type ItemHandlers = (item: BlockItem) => Omit<ComponentProps<"g">, "children">;

export function Scene({
  model,
  angles,
  ex,
  clock,
  selected,
  focusable,
  itemProps,
  hit = 0,
}: {
  model: BlockModel;
  angles: Angles;
  ex: number;
  clock: number;
  selected: string | null;
  focusable: boolean;
  itemProps: ItemHandlers;
  /** Side, in drawing units, of the least square a file answers the pointer in (24 CSS px at the drawn scale); 0 draws none. */
  hit?: number;
}) {
  const cam = camera({ ...angles, ex });
  const layers = freshLayers(model);
  const byPath = new Map(model.items.map((i) => [i.path, i]));

  // How far each fresh file has dropped, and each read file's turn.
  const arrival = (item: BlockItem) => (item.fresh ? progress(clock, layers.indexOf(item.layer) * LAYER_PITCH, duration.enter) : 1);
  const level = (path: string) => model.readLevels.findIndex((files) => files.includes(path));
  const lift = (item: BlockItem) => (1 - arrival(item)) * 40 + rowLift(item.row, angles.e, ex);

  const top = (item: BlockItem): Vec => [item.x, item.y, zTop(item.layer, ex) + ITEM_H + lift(item)];
  const under = (item: BlockItem): Vec => [item.x, item.y, zBase(item.layer, ex)];

  const link = (kind: Link["kind"], { from, to }: Edge, drawn: number): (Link & { gap: number }) | null => {
    const upper = byPath.get(from);
    const lower = byPath.get(to);
    return upper && lower
      ? { key: `${kind} ${from} ${to}`, kind, from: under(upper), to: top(lower), drawn, gap: upper.layer - 1 }
      : null;
  };

  const links: ReturnType<typeof link>[] = [];
  // The catalog pointer is permanent; in a commit its lower end travels from the old metadata file.
  const catalog = model.items.find((i) => i.kind === "catalog");
  const pointer = model.pointer ? byPath.get(model.pointer) : undefined;
  if (catalog && pointer) {
    const old = model.pointerFrom ? byPath.get(model.pointerFrom) : undefined;
    const t = old ? progress(clock, swapStart(model), duration.enter) : 1;
    const end = top(pointer).map((n, i) => (old ? top(old)[i] + (n - top(old)[i]) * t : n)) as Vec;
    links.push({ key: "pointer", kind: "pointer", from: under(catalog), to: end, drawn: 1, gap: 3 });
  }

  links.push(
    ...model.writes.map((edge) => {
      const parent = byPath.get(edge.from)!;
      const start = Math.max(0, layers.indexOf(parent.layer)) * LAYER_PITCH + 100;
      return link("write", edge, progress(clock, start, LINK_MS));
    }),
    ...model.reads.map((edge) => link("read", edge, progress(clock, level(edge.from) * READ_PITCH + 100, 500))),
  );

  const linkVisible = Math.max(0, ex * 1.5 - 0.5);
  const labelVisible = Math.max(0, ex * 1.6 - 0.6);

  return (
    <>
      {layersOf(model.table).map((layer, k) => {
        const z: [number, number] = [zBase(k, ex), zTop(k, ex)];
        const percent = 6 + k * 3;
        // Back to front.
        const items = model.items
          .filter((i) => i.layer === k)
          .sort((a, b) => dot([a.x, a.y, 0], cam.v) - dot([b.x, b.y, 0], cam.v) || b.row - a.row);
        const corner = ([[-HALF, -HALF], [HALF, -HALF], [HALF, HALF], [-HALF, HALF]] as const)
          .map(([x, y]) => project(cam, x, y, (z[0] + z[1]) / 2))
          .reduce((best, p) => (p[0] > best[0] ? p : best));
        return (
          <g key={layer.name}>
            <g data-layer={layer.name}>
              <Box
                cam={cam}
                x={[-HALF, HALF]}
                y={[-HALF, HALF]}
                z={z}
                top={mix("var(--accent)", percent, "var(--ground)")}
                side={mix("var(--accent)", percent + 5, "var(--ground)")}
                edge={SLAB_EDGE}
              />
              {hit > 0 && (
                // Under every file of the layer, so a file's own mark always wins the pointer where marks overlap.
                <g aria-hidden="true">
                  {items.map((item) => {
                    const [cx, cy] = project(cam, item.x, item.y, z[1] + lift(item) + ITEM_H / 2);
                    return (
                      <g key={item.path} data-hit={item.path} className="cursor-pointer" {...itemProps(item)}>
                        <rect
                          x={(cx - hit / 2).toFixed(1)}
                          y={(cy - hit / 2).toFixed(1)}
                          width={hit.toFixed(1)}
                          height={hit.toFixed(1)}
                          fill="transparent"
                        />
                      </g>
                    );
                  })}
                </g>
              )}
              {items.map((item) => {
                const half = (item.kind === "catalog" ? 46 : 30) / 2;
                const turn = level(item.path);
                // Until the read reaches its layer a file keeps the colour it had.
                const state = turn >= 0 && clock < turn * READ_PITCH ? item.rest : item.state;
                const pruned = item.pruned && clock >= (model.readLevels.length - 1) * READ_PITCH;
                const opacity = arrival(item) * (pruned ? 0.25 : 1);
                const colours = PALETTE[state];
                const chosen = selected === item.path;
                const base = z[1] + lift(item);
                const [cx, cy] = project(cam, item.x, item.y, base + ITEM_H / 2);
                return (
                  <g
                    key={item.path}
                    role="button"
                    aria-label={`${KIND_WORDS[item.kind]} ${itemTitle(item, model.table)}, ${STATE_WORDS[item.state]}`}
                    tabIndex={focusable ? 0 : -1}
                    data-path={item.path}
                    data-state={item.state}
                    data-pruned={item.pruned || undefined}
                    opacity={opacity.toFixed(2)}
                    className="cursor-pointer outline-none"
                    {...itemProps(item)}
                  >
                    <Box
                      cam={cam}
                      x={[item.x - half, item.x + half]}
                      y={[item.y - half, item.y + half]}
                      z={[base, base + ITEM_H]}
                      top={colours.top}
                      side={colours.side}
                      edge={chosen ? "var(--ink)" : colours.edge}
                      width={chosen || state === "read" ? 2 : 1}
                      dashed={state === "dead"}
                    />
                    {hit > 0 && (
                      // Not hit-tested (the rect under the layer is), so the file's own box is the least hit area.
                      <rect x={cx - hit / 2} y={cy - hit / 2} width={hit} height={hit} fill="none" pointerEvents="none" />
                    )}
                  </g>
                );
              })}
            </g>
            {linkVisible > 0.01 &&
              links.map((l) => l && l.gap === k && <Connector key={l.key} cam={cam} link={l} visible={linkVisible} />)}
            <g aria-hidden="true" opacity={labelVisible.toFixed(2)}>
              <path
                d={`M${(corner[0] + 8).toFixed(1)} ${corner[1].toFixed(1)} H${(corner[0] + 28).toFixed(1)}`}
                fill="none"
                className="stroke-edge"
              />
              <text x={(corner[0] + 36).toFixed(1)} y={(corner[1] - 2).toFixed(1)} className="fill-ink font-sans text-card-title font-medium">
                {layer.name}
              </text>
              <text x={(corner[0] + 36).toFixed(1)} y={(corner[1] + 13).toFixed(1)} className="fill-muted-foreground font-mono text-mono-xs tracking-normal">
                {layer.sub}
              </text>
            </g>
          </g>
        );
      })}
    </>
  );
}
