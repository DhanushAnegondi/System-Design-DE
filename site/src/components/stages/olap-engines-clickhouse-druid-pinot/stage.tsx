"use client";

// Parts as rows of granules: each cell's width is its share of the part's rows, a lit cell is a granule the
// query reads, and a dimmed row is a part the min-max index skipped. The rollup, replace and limit steps draw
// whole parts as chips instead. The step's numbers sit under the drawing. Nothing moves at rest.
import { useStep } from "@/player/provider";
import { START, STEPS, type Chip, type Moment, type PartView } from "./scenes";

const WIDTH = 340;
const HEIGHT = 250;
const LEFT = 8;
const CELLS = 62; // where the granule cells start, after the part name
const RIGHT = WIDTH - 8;
const TOP = 34;
const ROW = 20;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";

function Part({ part, y }: { part: PartView; y: number }) {
  const total = part.cells.reduce((a, b) => a + b, 0);
  const span = RIGHT - CELLS;
  const widths = part.cells.map((rows) => (rows / total) * span);
  const starts = widths.map((_, i) => CELLS + widths.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <g data-part={part.name} data-dim={part.dim || undefined} opacity={part.dim ? 0.28 : 1}>
      <text x={LEFT} y={y + 12} className={muted}>{part.name}</text>
      {widths.map((w, i) => (
        <rect
          key={i}
          data-granule={part.lit.includes(i) ? "read" : "skipped"}
          x={starts[i] + 0.5}
          y={y}
          width={Math.max(w - 1, 1)}
          height={16}
          rx={2}
          className={`motion-safe:transition-colors motion-safe:duration-500 ${part.lit.includes(i) ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"}`}
        />
      ))}
    </g>
  );
}

function Chips({ chips }: { chips: Chip[] }) {
  const cols = chips.length <= 2 ? 2 : chips.length <= 8 ? 4 : 7;
  const gap = 6;
  const w = (RIGHT - LEFT - (cols - 1) * gap) / cols;
  return (
    <g>
      {chips.map((chip, i) => {
        const x = LEFT + (i % cols) * (w + gap);
        const y = TOP + Math.floor(i / cols) * 30;
        return (
          <g key={`${chip.label}-${i}`} data-chip={chip.refused ? "refused" : chip.lit ? "lit" : "plain"}>
            <rect
              x={x}
              y={y}
              width={w}
              height={24}
              rx={4}
              className={chip.refused ? "fill-(--status-fail-bg) stroke-(--status-fail-text)" : chip.lit ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"}
            />
            <text x={x + w / 2} y={y + 16} textAnchor="middle" className={chip.refused ? "fill-(--status-fail-text) font-mono text-[11px]" : ink}>{chip.label}</text>
          </g>
        );
      })}
    </g>
  );
}

export function OlapStage() {
  const step = useStep();
  const moment: Moment = step ? STEPS[step.index].moment : START;
  const rows = moment.parts?.length ?? 0;
  const chipRows = moment.chips ? Math.ceil(moment.chips.length / (moment.chips.length <= 2 ? 2 : moment.chips.length <= 8 ? 4 : 7)) : 0;
  const linesTop = TOP + Math.max(rows * ROW, chipRows * 30) + 20;
  const said = [moment.head, ...moment.lines].join(". ");
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" role="img" aria-label={`${said}.`}>
        <text data-head x={LEFT} y={18} className={ink}>{moment.head}</text>
        {moment.parts?.map((part, i) => <Part key={part.name} part={part} y={TOP + i * ROW} />)}
        {moment.chips && <Chips chips={moment.chips} />}
        {moment.lines.map((line, i) => (
          <text key={line} data-line x={LEFT} y={linesTop + i * 18} className={i ? muted : ink}>{line}</text>
        ))}
      </svg>
    </div>
  );
}
