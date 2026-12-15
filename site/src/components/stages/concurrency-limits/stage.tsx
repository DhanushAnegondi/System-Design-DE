"use client";

// Runner slots and a connection bar against the budget. The only movement is the connection bar filling, on the step
// that counts connections; past the server's 100 it takes the fail colour.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { capture, RUNNERS, type Runners } from "./scenes";

const WIDTH = 340;
const SCALE = (WIDTH - 2) / 128;
const SLOT = 42;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
const VERDICT: Record<Runners, (connections: number) => string[]> = {
  "1": () => ["too slow for an 8 hour night"],
  "4": () => ["fits the pool and an 8 hour night"],
  "16": (connections) => [`${connections} is over the server's 100`],
};

export function RunnersStage() {
  const step = useStep();
  const [runners, setRunners] = useState<Runners>("16");
  const index = step ? step.index + 1 : 0;
  const count = Number(runners);
  const { minutes, connections } = capture.backfill_90[runners];
  const running = index ? count : 0;
  const used = index > 1 ? connections : 0;
  const result = index === 3 ? [`90 days: ${minutes.toLocaleString("en-US")} min${runners === "16" ? " on paper" : ""}`, ...VERDICT[runners](connections)] : [];

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <Segmented label="Day loads at once" variant="pills" value={runners} onChange={(v) => setRunners(v as Runners)} options={RUNNERS.map((r) => ({ value: r, label: `${r} runner${r === "1" ? "" : "s"}` }))} />
      <Simulated />
      <svg viewBox={`0 0 ${WIDTH} 190`} className="block w-full" role="img" aria-label={`${running} day loads running, ${used} connections asked for.${result.length ? ` ${result.join(", ")}.` : ""}`}>
        <text x={1} y={12} className={ink}>{`Day loads running: ${running}`}</text>
        {Array.from({ length: 16 }, (_, i) => (
          <rect key={i} data-slot={i < running ? "running" : "free"} x={1 + (i % 8) * SLOT} y={20 + Math.floor(i / 8) * 26} width={SLOT - 5} height={20} rx={5} className={i < running ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
        ))}

        <g data-connections={used}>
          <text x={1} y={90} className={ink}>{`Connections asked for: ${used}`}</text>
          <rect x={0.5} y={98.5} width={WIDTH - 1} height={20} rx={5} className="fill-plate stroke-edge" />
          <rect x={1} y={99} width={used * SCALE} height={19} rx={5} className={`${used > 100 ? "fill-(--status-fail-bg) stroke-(--status-fail-text)" : "fill-(--accent-tint) stroke-accent"} motion-safe:transition-[width] motion-safe:duration-700`} />
          {[40, 100].map((mark) => (
            <rect key={mark} x={1 + mark * SCALE} y={96} width={2} height={26} className="fill-ink" />
          ))}
          <text x={1 + 40 * SCALE} y={136} textAnchor="middle" className={muted}>40 for jobs</text>
          <text x={1 + 100 * SCALE} y={136} textAnchor="middle" className={muted}>server: 100</text>
        </g>

        {result.map((line, i) => (
          <text key={line} data-result="" x={WIDTH / 2} y={160 + i * 20} textAnchor="middle" className={ink}>{line}</text>
        ))}
      </svg>
    </div>
  );
}
