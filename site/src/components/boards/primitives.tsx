import { IBM_Plex_Mono } from "next/font/google";
import type { CSSProperties, ReactNode } from "react";
import "./boards.css";
import { BrandIcon, type ArchIconName } from "@/components/icons/brand-icon";
import { stripSqlComments } from "@/lib/sql";
import { type Axis, cornerCurve, curvePath, HEAD, headAt, threadPath } from "@/components/proto/thread/geometry";

const plex = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "600"], preload: false });
const ink = "var(--s-ink)";
const paper = "var(--s-paper)";
const head = "var(--s-head)";

type Point = readonly [x: number, y: number];
type Box = { x: number; y: number; width: number; height: number };
/** `phone` redraws a panel too wide to read at 390px; without it the stacked view reuses `content`.
 *  `null` leaves the panel out of the stacked view, for one that another panel's redraw already holds. */
type Panel = Box & {
  id: string; label: string; content: ReactNode; nextLabel?: string;
  phone?: { width: number; height: number; content: ReactNode } | null;
};

export type BoardProps = {
  title: string;
  description: string;
  /** One short line under the board: which moment it shows, or SIMULATED. */
  footnote?: string;
  panels: readonly Panel[];
  wires?: readonly (ArrowProps & { id: string })[];
  height?: number;
};

export function Board({ title, description, footnote, panels, wires, height = 540 }: BoardProps) {
  return (
    <figure className={`sd-board ${plex.className}`}>
      <svg className="sd-board-wide" viewBox={`0 0 1000 ${height}`} role="img" aria-label={title}>
        <desc>{description}</desc>
        <text x={500} y={38} textAnchor="middle" className="sd-board-title">{title}</text>
        {panels.map(({ id, x, y, content }) => <g key={id} transform={`translate(${x} ${y})`}>{content}</g>)}
        {wires?.map(({ id, ...wire }) => <BoardArrow key={id} {...wire} />)}
        {footnote && <text x={500} y={height - 8} textAnchor="middle" className="sd-board-label">{footnote}</text>}
      </svg>
      <div className="sd-board-stacked">
        <p className="sd-board-title">{title}</p>
        <p className="sr-only">{description}</p>
        {panels.map(({ id, label, nextLabel, phone, ...panel }) => {
          if (phone === null) return null;
          const { width, height, content } = phone ?? panel;
          return (
          <div key={id}>
            <svg viewBox={`-1 -1 ${width + 2} ${height + 2}`} role="img" aria-label={label} style={{ "--sd-panel-width": `${Math.max(260, width)}px` } as CSSProperties}>
              {content}
            </svg>
            {nextLabel && (
              <svg viewBox="0 0 240 42" className="sd-board-mobileWire" role="img" aria-label={nextLabel}>
                {/* The label ends left of the shaft, so a longer one grows away from it. */}
                <BoardArrow points={[[128, 1], [128, 37]]} label={{ text: nextLabel, at: [100, 24], anchor: "end" }} />
              </svg>
            )}
          </div>
          );
        })}
        {footnote && <p className="sd-board-source">{footnote}</p>}
      </div>
    </figure>
  );
}

export function HeaderBox({ width, height, title, icon, muted, children }: {
  width: number; height: number; title: readonly [string, string?]; icon?: ArchIconName; muted?: boolean; children: ReactNode;
}) {
  const lines = title[1] ? [title[0], title[1]] : [title[0]];
  return (
    <>
      <rect width={width} height={height} rx={9} fill={paper} stroke={ink} strokeWidth={1.25} />
      <path d={`M0 52V9q0-9 9-9H${width - 9}q9 0 9 9V52Z`} fill={muted ? "var(--s-grey)" : head} stroke={ink} strokeWidth={1.25} />
      {lines.map((line, i) => (
        <text key={i} x={width / 2} y={31 + (i - (lines.length - 1) / 2) * 17} textAnchor="middle" className="sd-board-header">{line}</text>
      ))}
      {/* The mark of what the box is, on a patch of ground so any colour reads on the header band. */}
      {icon && (
        <>
          <circle cx={17} cy={26} r={13} fill={paper} />
          <foreignObject x={8} y={17} width={18} height={18}>
            <BrandIcon name={icon} size={18} />
          </foreignObject>
        </>
      )}
      {children}
    </>
  );
}

export function CodeBox({ x, y, width, lines, payload }: {
  x: number; y: number; width: number; lines: readonly string[]; payload?: boolean;
}) {
  // A payload box holds JSON or messages; every other box may hold SQL.
  const shown = payload ? lines : stripSqlComments(lines.join("\n")).split("\n");
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={width} height={shown.length * 15 + 14} rx={6} fill={payload ? "var(--s-grey)" : "var(--s-code)"} stroke={ink} strokeWidth={1.25} />
      {shown.map((line, i) => <text key={i} x={10} y={19 + i * 15} xmlSpace="preserve" className="sd-board-code">{line}</text>)}
    </g>
  );
}

export function JsonPayloadBox({ value, ...box }: { value: object; x: number; y: number; width: number }) {
  return <CodeBox {...box} lines={JSON.stringify(value, null, 1).split("\n")} payload />;
}

type Cell = string | number | readonly (string | number)[];
export function MiniTable({ x, y, widths, headers, rows, rowHeight = 24, headerHeight = 24 }: {
  x: number; y: number; widths: readonly number[]; headers: readonly string[];
  rows: readonly { cells: readonly Cell[]; highlight?: boolean }[];
  rowHeight?: number; headerHeight?: number;
}) {
  return (
    <g>
      {widths.map((width, column) => {
        const columnX = x + widths.slice(0, column).reduce((total, preceding) => total + preceding, 0);
        const center = columnX + width / 2;
        return (
          <g key={column} textAnchor="middle" className="sd-board-label">
            <rect x={columnX} y={y} width={width} height={headerHeight} fill="var(--s-th)" stroke={ink} />
            <text x={center} y={y + headerHeight / 2 + 3.5} className="sd-board-tableHead">{headers[column]}</text>
            {rows.map(({ cells, highlight }, row) => {
              const top = y + headerHeight + row * rowHeight;
              const cell = cells[column];
              const lines = typeof cell === "string" || typeof cell === "number" ? [cell] : cell;
              return (
                <g key={row}>
                  <rect x={columnX} y={top} width={width} height={rowHeight} fill={highlight ? "var(--s-hi)" : paper} stroke={ink} />
                  {lines.map((line, i) => (
                    <text key={i} x={center} y={top + rowHeight / 2 + 3.5 + (i - (lines.length - 1) / 2) * 12}>{line}</text>
                  ))}
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

type ArrowProps = {
  points: readonly [from: Point, to: Point];
  /** The axis the thread leaves and arrives along: "y" when the two points share x, else "x". */
  axis?: Axis;
  /** For boxes in different rows and columns: one arc round this corner, in place of a wide S. */
  via?: Point;
  label?: { text: string; at: Point; anchor?: "start" | "middle" | "end" };
};

/** Every connector is one smooth thread. `faded` is the dashed, superseded link. */
export function BoardArrow({ points: [a, b], axis = a[0] === b[0] ? "y" : "x", via, label, faded }: ArrowProps & { faded?: boolean }) {
  const d = via
    ? curvePath(cornerCurve([...a], [...via], [...b]))
    : threadPath({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, axis === "x" ? b[1] : b[0], axis);
  const colour = faded ? ink : "var(--s-wire)";
  return (
    <g>
      <path data-thread d={d} fill="none" stroke={colour} strokeWidth={faded ? 1.3 : 2.25} strokeDasharray={faded ? "4 3" : undefined} />
      <path data-head d={HEAD} transform={headAt(d)} fill={colour} />
      {label && <text x={label.at[0]} y={label.at[1]} textAnchor={label.anchor ?? "middle"} className="sd-board-arrowLabel">{label.text}</text>}
    </g>
  );
}
