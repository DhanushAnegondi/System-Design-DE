// Presentational N4 drawing (02 N4). Hover, pin and cards belong to the caller, through itemProps.
// Inline token styles only, so the static PNG (results/sprint-2/diagrams) renders from this same file.
import type { AriaAttributes, DOMAttributes } from "react";
import { BrandIcon, ROLE_ICONS, type RoleIconName } from "../../components/icons/brand-icon";
import { HEAD } from "../../components/proto/thread/geometry";
import { layout } from "./layout";
import airflow from "./logos/airflow.svg";
import delta from "./logos/delta.svg";
import iceberg from "./logos/iceberg.svg";
import kafka from "./logos/kafka.svg";
import postgresql from "./logos/postgresql.svg";
import python from "./logos/python.svg";
import spark from "./logos/spark.svg";
import type { ArchitectureData } from "./types";

// Official marks, unaltered. Next gives an object with src, Vite a string.
const LOGOS: Record<string, string | { src: string }> = { airflow, delta, iceberg, kafka, postgresql, python, spark };

export type ArchitectureItemProps = DOMAttributes<Element> &
  AriaAttributes & { tabIndex?: number; role?: string };

export type ArchitectureViewProps = {
  data: ArchitectureData;
  /** Node or edge ids drawn in the accent. */
  accented?: readonly string[];
  dimmed?: readonly string[];
  /** Not drawn; an edge with a hidden end is not drawn either. */
  hidden?: readonly string[];
  /** The one node or edge with the pinned outline. */
  pinned?: string | null;
  /** Spread onto each node and edge: handlers, tabIndex, role. */
  itemProps?: (id: string) => ArchitectureItemProps;
  label?: string;
  /** Top to bottom, for a screen the left to right drawing does not fit. */
  vertical?: boolean;
  /** Left to right at a narrower width, for a frame too small for the full drawing. */
  compact?: boolean;
};

type Tier = "accent" | "dimmed" | "active";

const STROKE: Record<Tier, string> = { accent: "var(--accent)", dimmed: "var(--lo)", active: "var(--edge)" };

const TIER_CHANGE = (...properties: string[]) =>
  properties.map((property) => `${property} var(--d-fast) var(--ease-hl)`).join(", ");

/** One word per line over a short edge, so it fits the gap between two nodes; the lines grow upwards. */
function EdgeLabel({ text, at, accent }: { text: string; at: { x: number; y: number; stacked: boolean; end?: boolean }; accent: boolean }) {
  const lines = at.stacked ? text.split(" ") : [text];
  return (
    <text
      data-edge-label
      textAnchor={at.end ? "end" : "middle"}
      fill={accent ? "var(--accent)" : "var(--muted)"}
      style={{
        fontFamily: "var(--font-mono)",
        fontSize: "var(--t-mono-xs)",
        pointerEvents: "auto",
        transition: TIER_CHANGE("fill"),
      }}
    >
      {lines.map((line, i) => (
        <tspan key={i} x={at.x} y={at.y - (lines.length - 1 - i) * 13}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

export function ArchitectureView({
  data,
  accented = [],
  dimmed = [],
  hidden = [],
  pinned = null,
  itemProps,
  label = "Architecture diagram",
  vertical = false,
  compact = false,
}: ArchitectureViewProps) {
  const { nodes, edges, heads, labels, width, height } = layout(data, vertical, compact);
  const logoHeight = vertical ? 24 : 32;
  const tier = (id: string): Tier => (accented.includes(id) ? "accent" : dimmed.includes(id) ? "dimmed" : "active");
  const names = Object.fromEntries(data.nodes.map((n) => [n.id, n.label]));
  const outline = (id: string) => (pinned === id ? "1px solid var(--accent)" : undefined);

  return (
    <div
      role="group"
      aria-label={label}
      style={{
        overflow: "auto",
        maxWidth: "100%",
        minWidth: 0,
        background: "var(--plate)",
        border: "1px solid var(--lo)",
        borderRadius: "var(--r-lg)",
      }}
    >
      <div style={{ position: "relative", width, height, margin: "0 auto" }}>
        {data.nodes
          .filter((n) => !hidden.includes(n.id))
          .map((n) => {
            const box = nodes[n.id];
            const logo = n.logo ? LOGOS[n.logo] : undefined;
            // A part that is no product names its role in the data; an unknown name draws no icon.
            const role = n.logo && Object.hasOwn(ROLE_ICONS, n.logo) ? (n.logo as RoleIconName) : undefined;
            return (
              <div
                key={n.id}
                role="group"
                aria-label={`${n.label}: ${n.role}`}
                data-id={n.id}
                data-tier={tier(n.id)}
                style={{
                  position: "absolute",
                  left: box.x,
                  top: box.y,
                  width: box.w,
                  height: box.h,
                  boxSizing: "border-box",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "var(--s-1)",
                  padding: vertical ? "var(--s-1)" : "var(--s-2)",
                  textAlign: "center",
                  background: "var(--plate)",
                  border: `1px ${n.evidence === "docs" ? "dashed" : "solid"} ${STROKE[tier(n.id)]}`,
                  borderRadius: "var(--r-sm)",
                  outline: outline(n.id),
                  outlineOffset: 3,
                  transition: TIER_CHANGE("border-color", "outline-color"),
                }}
                {...itemProps?.(n.id)}
              >
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- static export, the mark is served as is
                  <img
                    src={typeof logo === "string" ? logo : logo.src}
                    alt=""
                    height={logoHeight}
                    // height fixed, width follows the file: the Iceberg mark is a wide wordmark
                    // a stylesheet reset (img height: auto) beats the attribute, so the height is a style too
                    style={{ height: logoHeight, maxWidth: "100%", objectFit: "contain" }}
                  />
                ) : role ? (
                  // The colour is set here too: the static PNG renders this file without globals.css.
                  <span style={{ display: "inline-flex", color: `var(${ROLE_ICONS[role].token})` }}>
                    <BrandIcon name={role} size={logoHeight} />
                  </span>
                ) : null}
                <span
                  style={{
                    color: tier(n.id) === "dimmed" ? "var(--muted)" : "var(--ink)",
                    transition: TIER_CHANGE("color"),
                    fontFamily: "var(--font-sans)",
                    fontSize: "var(--t-name)",
                    lineHeight: "var(--t-name-lh)",
                    fontWeight: "var(--t-name-weight)",
                    letterSpacing: "var(--t-name-tracking)",
                  }}
                >
                  {n.label}
                </span>
                <span
                  style={{
                    color: "var(--muted)",
                    fontFamily: "var(--font-mono)",
                    fontSize: "var(--t-mono-sm)",
                    lineHeight: "var(--t-mono-sm-lh)",
                    whiteSpace: "pre-line",
                  }}
                >
                  {n.tables.join("\n")}
                </span>
              </div>
            );
          })}
        <svg
          width={width}
          height={height}
          fill="none"
          style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}
        >
          {data.edges
            .filter((e) => ![e.id, e.from, e.to].some((id) => hidden.includes(id)))
            .map((e) => (
              <g
                key={e.id}
                role="group"
                aria-label={`${names[e.from]} to ${names[e.to]}: ${e.moves}`}
                data-id={e.id}
                data-tier={tier(e.id)}
                style={{ outline: outline(e.id), outlineOffset: 3 }}
                {...itemProps?.(e.id)}
              >
                {/* wide invisible hit area for the thin line; set below a level one, or label plus line is under 24 px tall */}
                <path
                  d={edges[e.id]}
                  transform={nodes[e.from].y === nodes[e.to].y ? "translate(0 8)" : undefined}
                  stroke="transparent"
                  strokeWidth={24}
                  style={{ pointerEvents: "stroke" }}
                />
                <path
                  data-thread
                  d={edges[e.id]}
                  stroke={STROKE[tier(e.id)]}
                  strokeWidth={1.25}
                  style={{ transition: TIER_CHANGE("stroke") }}
                />
                <path data-head d={HEAD} transform={heads[e.id]} fill={STROKE[tier(e.id)]} style={{ transition: TIER_CHANGE("fill") }} />
                {e.label && <EdgeLabel text={e.label} at={labels[e.id]} accent={tier(e.id) === "accent"} />}
              </g>
            ))}
        </svg>
      </div>
    </div>
  );
}
