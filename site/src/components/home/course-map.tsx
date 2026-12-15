// The home page's course map: the tracks drawn as the stages of a data platform, in the order data flows
// (sources, ingestion, streaming or batch, storage, modeling, serving), with quality as a rail under the flow and the
// platform as the frame around it. Each track node links to its section of the topic list and shows its topic count.
// Server rendered, no client code: course-map.css assembles it once at first paint (DS 6.1 "Map assemble") and
// replays one hop when a node is pointed at or focused. Reduced motion gets the settled map at first paint.
// The drawing is SVG; everything that moves is HTML over it, moved by transform and opacity, so it runs on the
// compositor and stays smooth while the page hydrates.
import "./course-map.css";
import type { CSSProperties, ReactNode } from "react";
import { BrandIcon } from "@/components/icons/brand-icon";
import { TopicIcon } from "@/components/icons/topic-icon";
import { mapAssemble as T } from "@/lib/motion";

type Id = "sources" | "ingestion" | "streaming" | "storage" | "modeling" | "serving" | "quality" | "platform";

// Flow order: the order nodes appear in, and the packet's path.
const FLOW: Id[] = ["sources", "ingestion", "streaming", "storage", "modeling", "serving"];

// Sources and serving are the ends of the flow, not tracks: they draw but do not link.
// Icons: a product mark where the track is taught on that product (Kafka, Iceberg), else the track's topic glyph or a
// generic role icon (IC-1, IC-2).
const STAGES: Record<Id, { name: string; short?: string; track?: string; icon: (size: number) => ReactNode }> = {
  sources: { name: "Sources", short: "Source", icon: (s) => <BrandIcon name="database" size={s} /> },
  ingestion: { name: "Ingestion", short: "Ingest", track: "ingestion", icon: (s) => <TopicIcon slug="ingestion-patterns" size={s} /> },
  streaming: { name: "Streaming", short: "Stream", track: "streaming", icon: (s) => <BrandIcon name="kafka" size={s} /> },
  storage: { name: "Storage", short: "Store", track: "storage", icon: (s) => <BrandIcon name="iceberg" size={s} /> },
  modeling: { name: "Modeling", short: "Model", track: "modeling", icon: (s) => <TopicIcon slug="star-snowflake-obt-vault" size={s} /> },
  serving: { name: "Serving", short: "Serve", icon: (s) => <BrandIcon name="web" size={s} /> },
  quality: { name: "Quality and observability", short: "Quality", track: "quality", icon: (s) => <TopicIcon slug="revenue-table-quality-gate" size={s} /> },
  platform: { name: "Platform and governance", short: "Platform", track: "platform", icon: (s) => <TopicIcon slug="data-platform-layers" size={s} /> },
};

// below: the plate sits on the point and its words hang under it. center and start: plate and words in a row,
// centred on the point or starting at it.
type Side = "below" | "center" | "start";

type Layout = {
  w: number;
  h: number;
  plate: number;
  icon: number;
  at: Record<Id, [number, number, Side]>;
  /** The batch lane beside streaming, from ingestion to storage, over the row where no words hang. */
  lane?: { d: string; label: [number, number] };
  /** The quality rail: x0, x1, y. */
  rail: [number, number, number];
  /** Words: full names and "13 topics", or short names and "13". */
  short: boolean;
};

const flowAt = (xs: number[], y: number) => Object.fromEntries(FLOW.map((id, i) => [id, [xs[i], y, "below"]])) as Record<(typeof FLOW)[number], [number, number, Side]>;

// The wide map (two columns from 1024 px): one row of stages, the batch lane over streaming, the rail under the row.
// Room between rows is set for the narrowest column (27.5rem), where the drawing is at 0.69 scale and the words are
// not: the e2e spec checks that the row's words stay clear of the rail's node at 1024 px.
const WIDE: Layout = {
  w: 640,
  h: 320,
  plate: 44,
  icon: 20,
  at: { ...flowAt([64, 166, 269, 371, 474, 576], 136), quality: [320, 270, "center"], platform: [24, 40, "start"] },
  lane: { d: "M166 136 V104 C166 94 174 88 184 88 H353 C363 88 371 94 371 104 V136", label: [269, 88] },
  rail: [64, 576, 270],
  short: false,
};

// The phone strip: the same stages in one compact row, fit to 358 px, named by what each does.
const STRIP: Layout = {
  w: 360,
  h: 176,
  plate: 32,
  icon: 16,
  at: { ...flowAt([30, 90, 150, 210, 270, 330], 78), quality: [180, 150, "center"], platform: [12, 26, "start"] },
  rail: [30, 330, 150],
  short: true,
};

const ms = (n: number) => `${n}ms`;
const line = (x0: number, x1: number, y: number) => `M${x0} ${y} H${x1}`;

/** The wire into each linked node: the one that goes live, and the path its hop packet takes. */
function incoming(layout: Layout): Partial<Record<Id, [number, number, number]>> {
  const into: Partial<Record<Id, [number, number, number]>> = {};
  FLOW.forEach((id, i) => {
    if (i === 0) return;
    const [x0, y] = layout.at[FLOW[i - 1]];
    into[id] = [x0, layout.at[id][0], y];
  });
  const [x0, , y] = layout.rail;
  into.quality = [x0, layout.at.quality[0], y];
  return into;
}

export function CourseMap({ variant, counts, className = "" }: { variant: "wide" | "strip"; counts: Record<string, number>; className?: string }) {
  const L = variant === "wide" ? WIDE : STRIP;
  const order: Id[] = [...FLOW, "quality", "platform"];
  const into = incoming(L);
  const [flowX0, flowY] = L.at.sources;
  const flowX1 = L.at.serving[0];
  const wires = FLOW.slice(1).map((id, i) => ({ id, d: line(L.at[FLOW[i]][0], L.at[id][0], flowY), at: (i + 1) * T.stagger }));
  const [railX0, railX1, railY] = L.rail;
  const railAt = order.indexOf("quality") * T.stagger;
  // Lines over the drawing as HTML: --x0, --x1 and --y are fractions of the drawing, so they move on the compositor.
  const span = (x0: number, x1: number, y: number) => ({ "--x0": x0 / L.w, "--x1": x1 / L.w, "--y": y / L.h }) as CSSProperties;
  // Each wire, with when its cover retracts and how long it takes.
  const drawn = [
    ...wires.map((w) => ({ key: w.id, d: w.d, at: w.at, dur: "var(--d-fast)" })),
    ...(L.lane ? [{ key: "lane", d: L.lane.d, at: T.stagger * 2, dur: "var(--d-paint)" }] : []),
    { key: "rail", d: line(railX0, railX1, railY), at: railAt, dur: "var(--d-fast)" },
  ];

  return (
    <figure
      aria-label="Course map: the tracks in the order data flows"
      data-map={variant}
      className={`course-map relative w-full ${className}`}
      style={{ aspectRatio: `${L.w} / ${L.h}`, "--plate": `${L.plate}px` } as CSSProperties}
    >
      {/* The frame is its own layer, so it fades in on the compositor. */}
      <svg aria-hidden viewBox={`0 0 ${L.w} ${L.h}`} className="map-frame absolute inset-0 size-full overflow-visible" style={{ "--at": ms(order.indexOf("platform") * T.stagger) } as CSSProperties}>
        <rect x={4} y={4} width={L.w - 8} height={L.h - 8} rx={variant === "wide" ? 28 : 20} />
      </svg>
      <svg aria-hidden viewBox={`0 0 ${L.w} ${L.h}`} className="absolute inset-0 size-full overflow-visible">
        {drawn.map((w) => (
          <path key={w.key} d={w.d} className="map-wire" />
        ))}
        {/* Each wire is dashed at rest (P5), so it draws on from under a cover in the ground colour, whose dash
            slides off the far end (stroke-dashoffset), left to right. At rest the cover is gone. */}
        {drawn.map((w) => (
          <path key={w.key} d={w.d} pathLength={1} className="map-cover" style={{ "--at": ms(w.at), "--dur": w.dur } as CSSProperties} />
        ))}
      </svg>
      {L.lane && (
        <span
          className="map-lane-label absolute font-mono text-mono-xs text-muted-foreground"
          style={{ ...span(L.lane.label[0], L.lane.label[0], L.lane.label[1]), "--at": ms(T.stagger * 3) } as CSSProperties}
        >
          batch
        </span>
      )}

      {/* Hover and focus: the wire into the node goes live and one packet hops along it. */}
      {Object.entries(into).map(([id, [x0, x1, y]]) => (
        <span key={id} aria-hidden>
          <span data-to={id} className="map-live" style={span(x0, x1, y)} />
          <span data-to={id} className="map-hop map-dot" style={span(x0, x1, y)} />
        </span>
      ))}

      {/* First paint: the trail and the one packet that travels the whole flow and lands in serving. */}
      <span aria-hidden className="map-trail" style={span(flowX0, flowX1, flowY)} />
      <span aria-hidden data-map-packet className="map-packet map-dot" style={span(flowX0, flowX1, flowY)} />

      {order.map((id, i) => {
        const [x, y, side] = L.at[id];
        const stage = STAGES[id];
        const count = stage.track ? counts[stage.track] ?? 0 : undefined;
        const name = L.short && stage.short ? stage.short : stage.name;
        const style = { "--x": x / L.w, "--y": y / L.h, "--at": ms(i * T.stagger) } as CSSProperties;
        const body = (
          <span className={`map-node-in flex items-center ${side === "below" ? "flex-col gap-1" : "gap-2 rounded-(--r-pill) bg-plate pr-3"}`}>
            <span className="map-plate flex size-(--plate) shrink-0 items-center justify-center rounded-(--r-sm) border border-mid bg-plate">{stage.icon(L.icon)}</span>
            <span className={`flex whitespace-nowrap ${side === "below" ? "flex-col items-center" : L.short ? "items-baseline gap-1.5" : "flex-col"}`}>
              <span className={`map-name ${L.short ? "map-name-short" : "text-card-title"}`}>{name}</span>
              {count !== undefined && (
                <span className="font-mono text-mono-xs text-muted-foreground tabular-nums">{L.short ? count : `${count} topics`}</span>
              )}
            </span>
          </span>
        );
        return stage.track ? (
          <a
            key={id}
            href={`#section-${stage.track}`}
            data-node={id}
            data-side={side}
            style={style}
            className="map-node group absolute rounded-(--r-sm) focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus"
          >
            {body}
          </a>
        ) : (
          <span key={id} data-node={id} data-side={side} style={style} className="map-node absolute">
            {body}
          </span>
        );
      })}
    </figure>
  );
}
