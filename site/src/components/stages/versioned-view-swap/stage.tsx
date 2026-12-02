"use client";

// The view on top, the two price lists below, and one thread from the view to the list it reads.
import { Thread, ThreadStage } from "@/components/proto/thread/thread";
import { useStep } from "@/player/provider";
import { scene, v1, v2, type Rates } from "./scenes";

const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";

function List({ x, name, rows, live }: { x: number; name: string; rows: Rates; live: boolean }) {
  return (
    <g data-table={name} transform={`translate(${x} 96)`}>
      <rect width={150} height={92} rx={6} className={live ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
      <text x={75} y={20} textAnchor="middle" className={ink}>{name}</text>
      {rows.map(([zone, cents], i) => (
        <g key={zone}>
          <text x={14} y={42 + i * 18} className={muted}>{zone}</text>
          <text x={136} y={42 + i * 18} textAnchor="end" className={ink}>{cents}</text>
        </g>
      ))}
    </g>
  );
}

export function SwapStage() {
  const step = useStep();
  const { live, built, release, reads, said } = scene.frames[step ? step.index + 1 : 0];
  const label = `current_rates reads rates_v${live}: north ${reads}. Release row: ${release}.${said ? ` ${said}.` : ""}`;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col gap-2">
      <ThreadStage label={label} axis="y" viewBox="0 0 340 244" className="mx-auto block w-full">
        <Thread from={{ x: 170, y: 48 }} to={{ x: live === 1 ? 80 : 260, y: 96 }} />
        <g data-view={`rates_v${live}`}>
          <rect x={70} y={2} width={200} height={46} rx={6} className="fill-plate stroke-edge" />
          <text x={170} y={21} textAnchor="middle" className={ink}>current_rates (view)</text>
          <text x={170} y={38} textAnchor="middle" className={muted}>{`north reads ${reads} cents`}</text>
        </g>
        <List x={5} name="rates_v1" rows={v1} live={live === 1} />
        {built && <List x={185} name="rates_v2" rows={v2} live={live === 2} />}
        <text x={170} y={212} textAnchor="middle" className={muted}>release row</text>
        <text data-release="" x={170} y={226} textAnchor="middle" className={ink}>{release}</text>
        {said && <text x={170} y={242} textAnchor="middle" className="fill-accent font-mono text-[11px] font-medium">{said}</text>}
      </ThreadStage>
    </div>
  );
}
