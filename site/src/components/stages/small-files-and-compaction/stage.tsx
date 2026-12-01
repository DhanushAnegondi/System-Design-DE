"use client";

// Three days of one table, a mark per data file. A lit mark is read by the current version; a dimmed one is kept
// only for older versions; after cleanup it is gone.
import { useStep } from "@/player/provider";
import { DAYS, START, STEPS } from "./scenes";

const WIDTH = 340;
const [TOP, ROW, MARK, GAP, LEFT] = [22, 40, 18, 4, 50];
const LINES = TOP + DAYS.length * ROW + 14;
const HEIGHT = LINES + 3 * 18 - 6;
const LIT = "fill-(--accent-tint) stroke-accent";

export function FileStage() {
  const step = useStep();
  const moment = step ? STEPS[step.index] : START;
  const lines = [moment.live, moment.stored, moment.note];
  const compacted = moment.small !== "live";

  return (
    <div className="mx-auto w-full min-w-0 max-w-[30rem]">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" role="img" aria-label={`${lines.join(". ")}.`}>
        <text x={LEFT} y={12} className="fill-muted-foreground font-mono text-[11px]">{moment.small === "removed" ? "small files removed" : "10 small files a day"}</text>
        {compacted && <text x={WIDTH - 2} y={12} textAnchor="end" className="fill-muted-foreground font-mono text-[11px]">compacted</text>}
        {DAYS.map((day, row) => {
          const y = TOP + row * ROW;
          return (
            <g key={day}>
              <text x={2} y={y + 19} className="fill-ink font-mono text-[11px]">{day.slice(5)}</text>
              {moment.small !== "removed" &&
                Array.from({ length: 10 }, (_, i) => (
                  <rect key={i} data-file data-state={moment.small} x={LEFT + i * (MARK + GAP)} y={y} width={MARK} height={28} rx={3} opacity={compacted ? 0.28 : 1} className={`motion-safe:transition-opacity motion-safe:duration-500 ${compacted ? "fill-plate stroke-edge" : LIT}`} />
                ))}
              {compacted && <rect data-file data-state="live" x={WIDTH - 64} y={y} width={62} height={28} rx={3} className={LIT} />}
            </g>
          );
        })}
        {lines.map((line, i) => (
          <text key={i} data-count x={WIDTH / 2} y={LINES + i * 18} textAnchor="middle" className="fill-ink font-mono text-[11px]">{line}</text>
        ))}
      </svg>
    </div>
  );
}
