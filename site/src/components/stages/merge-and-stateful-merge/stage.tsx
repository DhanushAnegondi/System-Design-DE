"use client";

// Who is writing above, the two stock rows it hits below, its answer last. One column, so it fits a phone.
import { useStep } from "@/player/provider";
import { held, key, scene } from "./scenes";

const WIDTH = 340;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
const accented = "fill-accent font-mono text-[11px] font-medium";

export function MergeStage() {
  const step = useStep();
  const { who, rows, said } = scene.frames[step ? step.index + 1 : 0];
  const spoken = rows.map((r) => `${key(r)} ${held(r)}`).join("; ");

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col gap-2">
      <svg viewBox={`0 0 ${WIDTH} 176`} className="mx-auto block w-full" role="img" aria-label={`${who}. ${spoken}.${said ? ` ${said}.` : ""}`}>
        <text x={WIDTH / 2} y={18} textAnchor="middle" className={ink}>{who}</text>
        <path d={`M${WIDTH / 2 - 14} 26C${WIDTH / 2 - 14} 42 ${WIDTH / 2 + 14} 32 ${WIDTH / 2 + 14} 48`} className="fill-none stroke-muted-foreground" strokeWidth={1.5} />
        <text x={20} y={64} className={muted}>stock_current</text>
        {rows.map((r, i) => (
          <g key={key(r)} data-row={key(r)} transform={`translate(20 ${72 + i * 34})`}>
            <rect width={300} height={28} rx={6} className={said ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
            <text x={10} y={18} className={ink}>{key(r)}</text>
            <text x={290} y={18} textAnchor="end" className={ink}>{`qty ${r[2]}, v${r[3]}`}</text>
          </g>
        ))}
        {said && <text data-said="" x={WIDTH / 2} y={162} textAnchor="middle" className={accented}>{said}</text>}
      </svg>
    </div>
  );
}
