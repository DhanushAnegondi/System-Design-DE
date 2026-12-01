"use client";

// The parts of one table: days down, rider buckets across. A part the read opens is lit; a pruned one stays, dimmed.
import { useStep } from "@/player/provider";
import { BUCKETS, DAYS, MOMENTS, SPLIT, type Layout } from "./scenes";

const WIDTH = 340;
const [LEFT, TOP, CELL_W, CELL_H, GAP] = [48, 66, 68, 40, 4];
const across = (n: number) => n * CELL_W + (n - 1) * GAP;
const down = (n: number) => n * CELL_H + (n - 1) * GAP;
const HEIGHT = TOP + down(3) + 34;

function partsOf(layout: Layout) {
  if (layout === "day") return DAYS.map((id, row) => ({ id, x: LEFT, y: TOP + row * (CELL_H + GAP), w: across(4), h: CELL_H }));
  if (layout === "rider") return BUCKETS.map((id, col) => ({ id, x: LEFT + col * (CELL_W + GAP), y: TOP, w: CELL_W, h: down(3) }));
  return DAYS.flatMap((day, row) =>
    BUCKETS.map((b, col) => ({ id: `${day} ${b}`, x: LEFT + col * (CELL_W + GAP), y: TOP + row * (CELL_H + GAP), w: CELL_W, h: CELL_H })),
  );
}

export function PartsStage() {
  const step = useStep();
  const moment = step ? MOMENTS[step.index] : null;
  const layout = moment?.layout ?? "day";
  const parts = partsOf(layout);
  const open: readonly string[] = moment?.open ?? [];
  const count = moment ? `opens ${open.length} of ${parts.length}, ${moment.rows} rides` : "300 rides, 100 a day";
  const split = `Split ${SPLIT[layout]}`;
  const filter = moment ? `Read: ${moment.query}` : "Read: nothing yet";

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" role="img" aria-label={`${split}. ${filter}. ${count}${open.length ? `: ${open.join(", ")}` : ""}.`}>
        <text x={4} y={16} className="fill-ink font-mono text-[11px]">{split}</text>
        <text x={4} y={34} className="fill-muted-foreground font-mono text-[11px]">{filter}</text>
        {layout !== "day" && BUCKETS.map((b, col) => (
          <text key={b} x={LEFT + col * (CELL_W + GAP) + CELL_W / 2} y={TOP - 8} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">bucket {b.slice(1)}</text>
        ))}
        {layout !== "rider" && DAYS.map((day, row) => (
          <text key={day} x={4} y={TOP + row * (CELL_H + GAP) + CELL_H / 2 + 4} className="fill-muted-foreground font-mono text-[11px]">{day}</text>
        ))}
        {parts.map((p) => {
          const lit = open.includes(p.id);
          return (
            <g key={p.id} data-part={p.id} data-read={lit ? "" : undefined} className="motion-safe:transition-opacity motion-safe:duration-500" opacity={moment && !lit ? 0.28 : 1}>
              <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={6} className={lit ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
              {moment && (
                <text x={p.x + p.w / 2} y={p.y + p.h / 2 + 4} textAnchor="middle" className="fill-ink font-mono text-[11px]">{lit ? "read" : "skipped"}</text>
              )}
            </g>
          );
        })}
        <text data-count x={WIDTH / 2} y={HEIGHT - 10} textAnchor="middle" className="fill-ink font-mono text-[12px]">{count}</text>
      </svg>
    </div>
  );
}
