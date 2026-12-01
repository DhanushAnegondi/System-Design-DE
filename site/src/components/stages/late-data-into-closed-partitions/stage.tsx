"use client";

// One card per event day: the readings in the raw table and the row published for that day.
// One column, so the same drawing fits a phone.
import { useStep } from "@/player/provider";
import { DAYS, rawCount, scene, short, shown } from "./scenes";

const WIDTH = 340;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";

export function LateStage() {
  const step = useStep();
  const at = step ? step.index + 1 : 0;
  const frame = scene.frames[at];
  const was = scene.frames[Math.max(at - 1, 0)];
  const days = DAYS.map((day) => ({ day, raw: rawCount(frame.raw, day), published: shown(frame.daily, day), changed: rawCount(was.raw, day) !== rawCount(frame.raw, day) || shown(was.daily, day) !== shown(frame.daily, day) }));

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col gap-2">
      <svg viewBox={`0 0 ${WIDTH} 220`} className="mx-auto block w-full" role="img" aria-label={`${days.map((d) => `${short(d.day)}: ${d.raw} in raw, published ${d.published}`).join(". ")}.${frame.said ? ` ${frame.said}.` : ""}`}>
        <text x={10} y={16} className={muted}>day</text>
        <text x={80} y={16} className={muted}>readings_raw</text>
        <text x={200} y={16} className={muted}>fridge_daily</text>
        {days.map((d, i) => (
          <g key={d.day} data-day="" transform={`translate(0 ${28 + i * 48})`}>
            <rect x={1} width={WIDTH - 2} height={38} rx={8} className={d.changed ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
            <text x={10} y={23} className={ink}>{short(d.day)}</text>
            <text x={80} y={23} className={ink}>{`raw ${d.raw}`}</text>
            <text x={200} y={23} className={ink}>{`published ${d.published}`}</text>
          </g>
        ))}
        {frame.said && <text data-said="" x={WIDTH / 2} y={196} textAnchor="middle" className="fill-accent font-mono text-[11px] font-medium">{frame.said}</text>}
        <text x={WIDTH / 2} y={216} textAnchor="middle" className={muted}>Published: readings, highest. Tinted: changed.</text>
      </svg>
    </div>
  );
}
