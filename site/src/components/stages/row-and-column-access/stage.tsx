"use client";

// Three places: who is asking, the rides table, and what comes back. Returned rides travel down from the table,
// which is the only movement; a ride the reader does not get stays behind, dimmed.
import type { CSSProperties } from "react";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { usePlayer, useStep } from "@/player/provider";
import { chips, MOMENTS, type Chip, type Zone } from "./scenes";
import "../kafka-partitions-offsets-groups/activity.css";

const MOVE = 1300;
const WIDTH = 340;
const CHIP_W = 156;
const ZONES: Zone[] = ["who", "table", "result"];
const HEIGHT: Record<Zone, number> = { who: 64, table: 128, result: 128 };
const TOP: Record<Zone, number> = { who: 0, table: 76, result: 216 };
const NAMES: Record<Zone, string> = { who: "Who asks, and by what rule", table: "The rides table (with emails)", result: "What comes back" };

/** Two chips to a row, in the order the zone lists them. */
function place(list: Chip[]) {
  const seen: Record<Zone, number> = { who: 0, table: 0, result: 0 };
  return list.map((chip) => {
    const i = seen[chip.zone]++;
    return { ...chip, x: 10 + (i % 2) * (CHIP_W + 8), y: TOP[chip.zone] + 28 + Math.floor(i / 2) * 32 };
  });
}

export function AccessStage() {
  const step = useStep();
  const { speed } = usePlayer();
  const index = step ? step.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const now = place(chips(index));
  const said = index ? MOMENTS[index - 1].title : "Five rides ready";
  const holds = ZONES.map((zone) => `${NAMES[zone]}: ${now.filter((c) => c.zone === zone && !c.hidden).map((c) => c.label).join(", ") || "nothing"}`);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <svg viewBox={`0 0 ${WIDTH} ${TOP.result + HEIGHT.result + 1}`} className="block w-full" role="img" data-moving={moving ? "" : undefined} aria-label={`${said}. ${holds.join(". ")}.`}>
        {ZONES.map((zone) => (
          <g key={zone}>
            <rect x={0.5} y={TOP[zone] + 0.5} width={WIDTH - 1} height={HEIGHT[zone] - 1} rx={10} className="fill-plate stroke-edge" />
            <text x={10} y={TOP[zone] + 18} className="fill-muted-foreground font-mono text-[11px]">{NAMES[zone]}</text>
          </g>
        ))}
        <g key={index}>
          {now.map((chip) => {
            const source = moving && chip.from ? now.find((c) => c.zone === "table" && c.label.startsWith(chip.from!)) : undefined;
            return (
              <g
                key={`${chip.zone}-${chip.label}`}
                data-zone={chip.zone}
                data-hidden={chip.hidden ? "" : undefined}
                opacity={chip.hidden ? 0.28 : undefined}
                className={source ? "k-move" : undefined}
                transform={`translate(${chip.x} ${chip.y})`}
                style={source ? ({ "--from": `translate(${source.x}px, ${source.y}px)`, transform: `translate(${chip.x}px, ${chip.y}px)`, animationDuration: `${MOVE / speed}ms` } as CSSProperties) : undefined}
              >
                <rect width={CHIP_W} height={26} rx={6} className={chip.live ? "fill-(--accent-tint) stroke-accent" : "fill-ground stroke-edge"} />
                <text x={CHIP_W / 2} y={17} textAnchor="middle" className="fill-ink font-mono text-[11px] whitespace-pre">{chip.label}</text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
