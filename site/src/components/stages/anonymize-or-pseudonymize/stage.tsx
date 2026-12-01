"use client";

// Three places: the analyst's file, what an outsider can try, and the released report. Values are chips; on a
// step, what a place computes from another travels there. That trip is the only movement.
import type { CSSProperties } from "react";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { usePlayer, useStep } from "@/player/provider";
import { chips, MOMENTS, type Chip, type Zone } from "./scenes";
import "../kafka-partitions-offsets-groups/activity.css";

const MOVE = 1300;
const WIDTH = 340;
const ZONE_H = 96;
const ZONE_GAP = 14;
const CHIP_W = 156;
const ZONES: Zone[] = ["file", "outsider", "report"];
const TOP: Record<Zone, number> = { file: 0, outsider: ZONE_H + ZONE_GAP, report: 2 * (ZONE_H + ZONE_GAP) };

/** Two chips to a row, in the order the zone lists them. */
function place(list: Chip[]) {
  const seen: Record<Zone, number> = { file: 0, outsider: 0, report: 0 };
  return list.map((chip) => {
    const i = seen[chip.zone]++;
    return { ...chip, x: 10 + (i % 2) * (CHIP_W + 8), y: TOP[chip.zone] + 30 + Math.floor(i / 2) * 32 };
  });
}

export function ReleaseStage() {
  const step = useStep();
  const { speed } = usePlayer();
  const index = step ? step.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const now = place(chips(index));
  const names: Record<Zone, string> = {
    file: "The analyst's file",
    outsider: index === 4 ? "Someone who has the key" : "An outsider tries",
    report: "Released report",
  };
  const said = index ? MOMENTS[index - 1].title : "One rider's row ready";
  const holds = ZONES.map((zone) => `${names[zone]}: ${now.filter((c) => c.zone === zone).map((c) => c.label).join(", ") || "nothing"}`);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <svg viewBox={`0 0 ${WIDTH} ${TOP.report + ZONE_H + 1}`} className="block w-full" role="img" data-moving={moving ? "" : undefined} aria-label={`${said}. ${holds.join(". ")}.`}>
        {ZONES.map((zone) => (
          <g key={zone}>
            <rect x={0.5} y={TOP[zone] + 0.5} width={WIDTH - 1} height={ZONE_H - 1} rx={10} className="fill-plate stroke-edge" />
            <text x={10} y={TOP[zone] + 19} className="fill-muted-foreground font-mono text-[11px]">{names[zone]}</text>
          </g>
        ))}
        <g key={index}>
          {now.map((chip) => {
            const travels = moving && chip.from;
            const from = travels ? { x: 10, y: TOP[chip.from!] + 30 } : chip;
            return (
              <g
                key={`${chip.zone}-${chip.label}`}
                data-zone={chip.zone}
                className={travels ? "k-move" : undefined}
                transform={`translate(${chip.x} ${chip.y})`}
                style={travels ? ({ "--from": `translate(${from.x}px, ${from.y}px)`, transform: `translate(${chip.x}px, ${chip.y}px)`, animationDuration: `${MOVE / speed}ms` } as CSSProperties) : undefined}
              >
                <rect width={CHIP_W} height={26} rx={6} className={chip.live ? "fill-(--accent-tint) stroke-accent" : "fill-ground stroke-edge"} />
                <text x={CHIP_W / 2} y={17} textAnchor="middle" className="fill-ink font-mono text-[11px]">{chip.label}</text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
