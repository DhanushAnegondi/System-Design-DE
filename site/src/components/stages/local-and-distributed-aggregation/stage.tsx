"use client";

// Three workers on top, three station tasks below. A sub-total is born in its worker, then travels to the task of
// its station, where the task adds them up. The only movement is that trip. Three columns, so it fits a phone.
import type { CSSProperties } from "react";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { Simulated } from "@/components/proto/readouts/simulated";
import { usePlayer, useStep } from "@/player/provider";
import { MOMENTS, STATIONS, SUBTOTALS, total, WORKERS } from "./scenes";
import "../kafka-partitions-offsets-groups/activity.css";

const MOVE = 1300;
const WIDTH = 340;
const BOX = 104;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";

const column = (i: number) => 6 + i * (BOX + 8);
const TASK = 140; // top of the station tasks
const HEIGHT = TASK + 116;

// Where each sub-total starts (its worker, listed in order) and ends (its station task, listed by worker).
const CHIPS = SUBTOTALS.map((s, i) => {
  const inWorker = SUBTOTALS.slice(0, i).filter((o) => o.worker === s.worker).length;
  const inTask = SUBTOTALS.slice(0, i).filter((o) => o.station === s.station).length;
  return {
    ...s,
    from: [column(s.worker) + 8, 48 + inWorker * 22] as const,
    to: [column(STATIONS.indexOf(s.station)) + 8, TASK + 24 + inTask * 22] as const,
  };
});

function Box({ x, y, height, title }: { x: number; y: number; height: number; title: string }) {
  return (
    <>
      <rect x={x + 0.5} y={y + 0.5} width={BOX - 1} height={height} rx={10} className="fill-plate stroke-edge" />
      <text x={x + 8} y={y + 16} className={muted}>{title}</text>
    </>
  );
}

export function ShuffleStage() {
  const step = useStep();
  const { speed } = usePlayer();
  const index = step ? step.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const sent = index >= 2;
  const said = index ? MOMENTS[index - 1].title : "Fifteen rides on three workers";

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <Simulated />
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mx-auto block w-full" role="img" data-moving={moving ? "" : undefined} aria-label={`${said}. ${WORKERS.map((w) => `${w.name} reads ${w.rides.map((r) => r.station).join(" ")}`).join(", ")}.${index === 3 ? ` Totals: ${STATIONS.map((s) => `${s} ${total(s)}`).join(", ")}.` : ""}`}>
        <g key={index}>
          {WORKERS.map((w, i) => (
            <g key={w.name}>
              <Box x={column(i)} y={4} height={112} title={w.name} />
              <text x={column(i) + 8} y={36} className={ink}>{w.rides.map((r) => r.station).join(" ")}</text>
            </g>
          ))}

          {STATIONS.map((s, i) => (
            <g key={s}>
              <Box x={column(i)} y={TASK} height={112} title={`station ${s}`} />
              {index === 3 && (
                <>
                  <rect x={column(i) + 8} y={TASK + 90} width={88} height={20} rx={6} className="k-late fill-(--accent-tint) stroke-accent" />
                  <text data-total="" x={column(i) + 14} y={TASK + 104} className={ink}>{`total ${total(s)}`}</text>
                </>
              )}
            </g>
          ))}

          {index > 0 &&
            CHIPS.map((chip, i) => {
              const [x, y] = sent ? chip.to : chip.from;
              const travels = moving && index === 2;
              return (
                <g
                  key={i} data-chip="" data-at={sent ? "task" : "worker"} className={travels ? "k-move" : moving && index === 1 ? "k-fade" : undefined}
                  transform={`translate(${x} ${y})`}
                  style={travels ? ({ "--from": `translate(${chip.from[0]}px, ${chip.from[1]}px)`, transform: `translate(${x}px, ${y}px)`, animationDuration: `${MOVE / speed}ms` } as CSSProperties) : undefined}
                >
                  <rect width={88} height={20} rx={6} className={index < 3 ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
                  <text x={8} y={14} className={ink}>{`${chip.station}: ${chip.n}`}</text>
                </g>
              );
            })}
        </g>
      </svg>
    </div>
  );
}
