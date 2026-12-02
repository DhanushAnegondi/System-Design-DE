"use client";

// The 6 files of one table. A file the filter opens is lit; a skipped one stays, dimmed, and says why.
import { useStep } from "@/player/provider";
import { filesOf, MOMENTS, ORDER } from "./scenes";

const WIDTH = 340;
const [TOP, CELL_W, CELL_H, GAP] = [46, 164, 76, 8];
const HEIGHT = TOP + 3 * CELL_H + 2 * GAP + 30;

export function FilesStage() {
  const step = useStep();
  const moment = step ? MOMENTS[step.index] : null;
  const order = moment?.order ?? "arrival";
  const files = filesOf(order, moment?.filter);
  const title = `Rides ${ORDER[order]}`;
  const filter = moment ? `Filter: ${moment.said}` : "Filter: none yet";
  const count = moment ? `opens ${moment.open} of 6 files, ${moment.rows} rides read` : "300 rides in 6 files of 50";
  const opened = files.filter((f) => f.open).map((f) => f.number);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" role="img" aria-label={`${title}. ${filter}. ${count}${opened.length ? `: files ${opened.join(", ")}` : ""}.`}>
        <text x={4} y={16} className="fill-ink font-mono text-[11px]">{title}</text>
        <text x={4} y={34} className="fill-muted-foreground font-mono text-[11px]">{filter}</text>
        {files.map((f, i) => {
          const x = 2 + (i % 2) * (CELL_W + GAP);
          const y = TOP + Math.floor(i / 2) * (CELL_H + GAP);
          return (
            <g key={f.number} data-file={f.number} data-read={f.open ? "" : undefined}>
              <g className="motion-safe:transition-opacity motion-safe:duration-500" opacity={moment && !f.open ? 0.28 : 1}>
                <rect x={x} y={y} width={CELL_W} height={CELL_H} rx={6} className={f.open ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
                <text x={x + 8} y={y + 17} className="fill-ink font-mono text-[11px] font-semibold">File {f.number}</text>
                {f.lines.map((line, at) => (
                  <text key={at} x={x + 8} y={y + 34 + at * 15} className="fill-ink font-mono text-[11px]">{line}</text>
                ))}
              </g>
              {/* Outside the dimmed group: the reason a file is skipped has to stay readable. */}
              {moment && <text data-why x={x + 8} y={y + 68} className={`font-mono text-[11px] ${f.open ? "fill-ink" : "fill-muted-foreground"}`}>{f.why}</text>}
            </g>
          );
        })}
        <text data-count x={WIDTH / 2} y={HEIGHT - 8} textAnchor="middle" className="fill-ink font-mono text-[12px]">{count}</text>
      </svg>
    </div>
  );
}
