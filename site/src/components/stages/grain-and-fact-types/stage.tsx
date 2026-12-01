"use client";

// An event on the left, the fact table it writes on the right. A dot travels the thread, then the row appears.
// One drawing for desk and phone.
import type { CSSProperties } from "react";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { threadPath } from "@/components/proto/thread/geometry";
import { usePlayer, useStep } from "@/player/provider";
import "../kafka-partitions-offsets-groups/activity.css";
import "./stage.css";

export type Fact = "fct_ride" | "fct_station_day" | "fct_bike_repair" | "fct_dock_turnaway";
/** The rows on screen at one step, and the table the step wrote. */
export type Moment = { rows: Record<Fact, string[]>; event?: Fact };

const FACTS: [Fact, event: string, kind: string][] = [
  ["fct_ride", "ride ends", "transaction"],
  ["fct_station_day", "midnight", "periodic"],
  ["fct_bike_repair", "repair step", "accumulating"],
  ["fct_dock_turnaway", "turned away", "transaction, no measures"],
];
const PITCH = 84;
const MOVE = 900;

export function GrainStage({ moments }: { moments: Moment[] }) {
  const current = useStep();
  const { speed } = usePlayer();
  const index = current ? current.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const { rows, event } = moments[index];
  const held = FACTS.map(([fact]) => `${fact}: ${rows[fact].join("; ") || "empty"}`).join(". ");

  return (
    <div className="grain-stage">
      <svg viewBox="-1 0 342 332" role="img" aria-label={held} data-moving={moving ? "" : undefined}>
        <g key={index}>
          {FACTS.map(([fact, name, kind], i) => {
            const y = i * PITCH;
            const on = event === fact;
            // The newest row of the table this step wrote waits for the dot.
            const waits = on && moving ? { className: "k-late", style: { animationDelay: `${MOVE / speed}ms` } } : {};
            return (
              <g key={fact} data-fact={fact} data-on={on || undefined}>
                <rect className="box" y={y + 22} width={84} height={28} rx={6} />
                <text x={42} y={y + 40} textAnchor="middle">{name}</text>
                <path d={threadPath({ x: 84, y: y + 36 }, { x: 124, y: y + 36 }, y + 36, "x")} />
                <rect className="box" x={124} y={y + 0.5} width={216} height={72} rx={8} />
                <text x={134} y={y + 16} className="head">{fact}</text>
                <text x={330} y={y + 68} textAnchor="end" className="kind">{fact === "fct_station_day" && rows[fact].length ? `${kind}, sample rows` : kind}</text>
                {rows[fact].map((row, r) => (
                  <text key={row} data-row x={134} y={y + 34 + r * 17} {...(r === rows[fact].length - 1 ? waits : {})}>{row}</text>
                ))}
                {on && moving && (
                  <circle className="dot k-move" r={4} cx={0} cy={0} style={{ "--from": `translate(84px, ${y + 36}px)`, transform: `translate(124px, ${y + 36}px)`, animationDuration: `${MOVE / speed}ms` } as CSSProperties} />
                )}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
