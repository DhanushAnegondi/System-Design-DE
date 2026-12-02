// One drawing of a topic's architecture: official marks on tiles, curved edges, an optional group box. A topic with
// `tiers` is drawn as the tiers board instead. With `node` the nodes are buttons (the board); without it plain.
import { type ButtonHTMLAttributes, Fragment } from "react";
import { BrandIcon } from "@/components/icons/brand-icon";
import type { ArchEdge, ArchNode, TopicArch } from "@/content/arch/types";
import { place, placeTiers, TIER_ICON } from "./layout";
import { curvePath, HEAD, headAt } from "@/components/proto/thread/geometry";

type NodeProps = ButtonHTMLAttributes<HTMLButtonElement> & { "data-brand"?: "on" };
type Props = {
  topic: TopicArch;
  narrow: boolean;
  /** The node being read: its edges are drawn heavier and the others fade. */
  read?: string | null;
  node?: (node: ArchNode) => NodeProps;
};

const COLOUR: Record<ArchEdge["kind"], string> = { data: "var(--accent)", control: "var(--muted)", schedule: "var(--muted)" };

/** A table name such as raw.order_versions may break after its dot, so it stays inside the tile. */
const breakable = (name: string) =>
  name.split(/(?<=\.)/).map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {part}
    </Fragment>
  ));

/** Soft group colours in tier order, from the role tokens, so both themes are covered. */
const TONES = ["--role-web", "--role-queue", "--role-function", "--role-job", "--role-device", "--role-person"];

/** The tiers drawing (AD-1, AD-2): dashed titled groups, large icons with no box, level-and-upright arrows. */
function TierMap({ topic, narrow, read = null, node }: Props) {
  const { width, height, boxes, tiers, edges } = placeTiers(topic, narrow);
  const icon = narrow ? TIER_ICON.narrow : TIER_ICON.wide;
  return (
    // Kafka's mark is near black and has no tile here; the dark rule in globals.css loses to the icon's inline colour.
    <div data-brand="on" className="relative isolate mx-auto dark:[&_[data-icon=kafka]]:text-foreground!" style={{ width, height }}>
      {tiers
        .filter((tier) => tier.label)
        .map(({ label, box, titleX }, i) => {
          const tone = `var(${TONES[i % TONES.length]})`;
          return (
            // A dashed outline here means "one tier of the system" (SI-2, AD-1).
            <div
              key={label}
              data-tier
              className="absolute rounded-sm border border-dashed pt-1 text-center text-card-title whitespace-nowrap text-foreground"
              style={{ left: box.x, top: box.y, width: box.w, height: box.h, borderColor: tone, background: `color-mix(in srgb, ${tone} 5%, transparent)` }}
            >
              {titleX === undefined ? (
                label
              ) : (
                <span className="absolute -translate-x-1/2" style={{ left: titleX }}>
                  {label}
                </span>
              )}
            </div>
          );
        })}
      {/* The fail tint sits under the wires so it never hides an arrowhead; the ring stays on the tile. */}
      {topic.nodes
        .filter((n) => n.failing)
        .map((n) => (
          <div key={n.id} data-fail-fill aria-hidden className="absolute rounded-sm bg-(--status-fail-bg)" style={{ left: boxes[n.id].x, top: boxes[n.id].y, width: boxes[n.id].w, height: boxes[n.id].h }} />
        ))}
      {/* Above the node buttons, so a hover or pressed plate never covers a wire's last run or its head; clicks reach the buttons. */}
      <svg width={width} height={height} aria-hidden className="pointer-events-none absolute top-0 left-0 z-10 overflow-visible">
        {edges.map(({ edge, d, points: [[x0, y0], [x1, y1]], label }) => {
          const near = read === edge.from || read === edge.to;
          const colour = edge.kind === "data" ? "var(--ink)" : "var(--muted)";
          const ring = 4.5 / (Math.hypot(x1 - x0, y1 - y0) || 1);
          return (
            <g key={`${edge.from}-${edge.to}`} opacity={read && !near ? 0.3 : 1} className="transition-opacity motion-reduce:transition-none">
              <path data-wire d={d} fill="none" stroke={colour} strokeWidth={near ? 2.5 : 1.5} />
              {edge.kind === "schedule" && <circle data-schedule cx={x0 + (x1 - x0) * ring} cy={y0 + (y1 - y0) * ring} r={3.5} fill="var(--ground)" stroke={colour} strokeWidth={1.5} />}
              <path data-head d={HEAD} transform={headAt(d)} fill={colour} />
              {!narrow && edge.label && (
                <text
                  data-edge-label
                  x={label.x}
                  y={label.y}
                  textAnchor={label.anchor}
                  className="font-mono"
                  style={{ fontSize: "var(--t-mono-xs)", fill: "var(--muted)", paintOrder: "stroke", stroke: "var(--ground)", strokeWidth: 3 }}
                >
                  {edge.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {topic.nodes.map((n) => {
        const box = boxes[n.id];
        const style = { left: box.x, top: box.y, width: box.w, height: box.h };
        const face = (
          <>
            {/* Oracle's wordmark is 2.5 times as wide as tall: sized to the same width as the others. */}
            <span className="flex items-center" style={{ height: icon }}>
              <BrandIcon name={n.icon} size={n.icon === "oracle" ? icon * 0.4 : icon} />
            </span>
            <span className={`leading-tight text-balance text-foreground underline-offset-4 group-hover:underline group-focus-visible:underline group-aria-pressed:underline ${narrow ? "text-xs font-semibold" : "text-card-title"}`}>
              {breakable(n.name)}
            </span>
          </>
        );
        // The failing part of an incident board: the fail tone from the status tokens, a solid ring, never colour alone.
        const tile = `group absolute flex flex-col items-center gap-1 rounded-sm text-center ${n.failing ? "ring-2 ring-(--status-fail-text)" : ""}`;
        return node ? (
          <button key={n.id} type="button" data-failing={n.failing || undefined} {...node(n)} className={`${tile} cursor-pointer hover:bg-accent-tint focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-focus aria-pressed:bg-accent-tint`} style={style}>
            {face}
          </button>
        ) : (
          <div key={n.id} className={tile} style={style}>
            {face}
          </div>
        );
      })}
    </div>
  );
}

export function ArchMap(props: Props) {
  return props.topic.tiers ? <TierMap {...props} /> : <ThreadMap {...props} />;
}

function ThreadMap({ topic, narrow, read = null, node }: Props) {
  const { width, height, boxes, edges, group } = place(topic, narrow);
  return (
    <div data-brand="on" className="relative mx-auto" style={{ width, height }}>
      {group && topic.group && (
        <>
          <div className="absolute rounded-md bg-accent-tint" style={{ left: group.x, top: group.y, width: group.w, height: group.h }} />
          <p
            className="absolute flex -translate-x-1/2 items-center gap-1 font-mono text-mono-xs whitespace-nowrap text-muted-foreground"
            style={{ left: group.x + group.w / 2, top: group.y + 2 }}
          >
            <BrandIcon name={topic.group.icon} size={12} />
            {topic.group.label}
          </p>
        </>
      )}
      <svg width={width} height={height} aria-hidden className="absolute top-0 left-0 overflow-visible">
        {edges.map(({ edge, curve, label }) => {
          const near = read === edge.from || read === edge.to;
          // A scheduled call is solid like any other and starts at an open ring, just clear of its tile (SI-2).
          const [[x0, y0], [x1, y1]] = curve;
          const ring = 4.5 / (Math.hypot(x1 - x0, y1 - y0) || 1);
          return (
            <g key={`${edge.from}-${edge.to}`} opacity={read && !near ? 0.3 : 1} className="transition-opacity motion-reduce:transition-none">
              <path
                data-thread
                d={curvePath(curve)}
                fill="none"
                stroke={COLOUR[edge.kind]}
                strokeWidth={near ? 2.5 : 1.5}
              />
              {edge.kind === "schedule" && <circle data-schedule cx={x0 + (x1 - x0) * ring} cy={y0 + (y1 - y0) * ring} r={3.5} fill="var(--ground)" stroke={COLOUR.schedule} strokeWidth={1.5} />}
              <path data-head d={HEAD} transform={headAt(curvePath(curve))} fill={COLOUR[edge.kind]} />
              {!narrow && edge.label && (
                <text
                  data-edge-label
                  x={label.x}
                  y={label.y}
                  textAnchor={label.anchor}
                  className="font-mono"
                  style={{ fontSize: "var(--t-mono-xs)", fill: "var(--muted)", paintOrder: "stroke", stroke: "var(--ground)", strokeWidth: 3 }}
                >
                  {edge.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {topic.nodes.map((n) => {
        const box = boxes[n.id];
        const style = { left: box.x, top: box.y, width: box.w, height: box.h };
        const face = (
          <>
            <BrandIcon name={n.icon} size={narrow ? 22 : 28} />
            <span className="text-xs leading-tight text-balance text-foreground">{breakable(n.name)}</span>
            {!narrow && <span className="font-mono text-mono-xs leading-tight text-muted-foreground">{n.role}</span>}
          </>
        );
        const tile = "group absolute flex flex-col items-center justify-center gap-1 rounded-sm border border-lo bg-ground px-1 text-center text-muted-foreground";
        if (!node) {
          return (
            <div key={n.id} className={tile} style={style}>
              {face}
            </div>
          );
        }
        return (
          <button
            key={n.id}
            type="button"
            {...node(n)}
            className={`${tile} cursor-pointer hover:border-accent focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-focus aria-pressed:border-accent`}
            style={style}
          >
            {face}
          </button>
        );
      })}
    </div>
  );
}
