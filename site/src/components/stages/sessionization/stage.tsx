"use client";

// One rider on a time line. The only movement is the late event dropping into its place; the two visit blocks
// under the line then give way to one. Marks are filled shapes, so nothing here reads as a connector.
import type { CSSProperties } from "react";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { usePlayer, useStep } from "@/player/provider";
import { AFTER, BEFORE, EVENTS, LATE, minutes, MOMENTS, type Visit } from "./scenes";
import "../kafka-partitions-offsets-groups/activity.css";

const MOVE = 1300;
const WIDTH = 340;
const LINE = 82;
const DROP = 62; // how far above the line the late event waits
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";

const first = minutes(EVENTS[0].time);
const span = minutes(EVENTS[EVENTS.length - 1].time) - first;
const x = (time: string) => 22 + ((minutes(time) - first) * (WIDTH - 44)) / span;

/** The gaps worth naming: the quiet one that splits, then the two the late event leaves behind. */
function gaps(withLate: boolean) {
  const shown = EVENTS.filter((e) => withLate || !e.late);
  return shown.slice(1).flatMap((e, i) => {
    const before = shown[i];
    const length = minutes(e.time) - minutes(before.time);
    const nearLate = before.late || e.late;
    if (withLate ? !nearLate : length < 10) return [];
    return [{ at: (x(before.time) + x(e.time)) / 2, label: withLate ? `${length} min` : `${length} quiet min` }];
  });
}

const label = (v: Visit, only: boolean) =>
  only ? `1 visit: ${v.events} events, ${minutes(v.end) - minutes(v.start)} min` : `${v.events} events`;

export function SessionStage() {
  const step = useStep();
  const { speed } = usePlayer();
  const index = step ? step.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const withLate = index >= 2;
  const visits = index === 0 ? [] : index === 3 ? AFTER : BEFORE;
  const said = index ? MOMENTS[index - 1].title : "Four events from rider u1";

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <svg viewBox={`0 0 ${WIDTH} 168`} className="mx-auto block w-full" role="img" data-moving={moving ? "" : undefined} aria-label={`${said}. Events at ${EVENTS.filter((e) => withLate || !e.late).map((e) => e.time).join(", ")}.${visits.length ? ` Visits: ${visits.map((v) => `${v.start} to ${v.end}`).join(", ")}.` : ""}`}>
        <g key={index}>
          <rect x={8} y={LINE - 1} width={WIDTH - 16} height={2} rx={1} className="fill-edge" />

          {EVENTS.filter((e) => withLate || !e.late).map((e) => {
            const drops = e.late && moving && index === 2;
            return (
              <g
                key={e.id}
                className={drops ? "k-move" : undefined}
                style={drops ? ({ "--from": `translate(0px, -${DROP}px)`, animationDuration: `${MOVE / speed}ms` } as CSSProperties) : undefined}
              >
                <circle cx={x(e.time)} cy={LINE} r={6} className={e.late && index === 2 ? "fill-accent" : "fill-ink"} />
                <text data-event="" x={x(e.time)} y={LINE + 22} textAnchor="middle" className={ink}>
                  <tspan x={x(e.time)}>{e.id}</tspan>
                  <tspan x={x(e.time)} dy={13}>{e.time}</tspan>
                </text>
              </g>
            );
          })}

          {index > 0 && index < 3 &&
            gaps(withLate).map((g) => (
              <text key={g.at} data-gap="" x={g.at} y={LINE - 12} textAnchor="middle" className={moving && index === 2 ? `k-late ${muted}` : muted} style={moving && index === 2 ? { animationDelay: `${MOVE / speed}ms` } : undefined}>
                {g.label}
              </text>
            ))}
          {index === 2 && <text x={x(LATE.time)} y={16} textAnchor="middle" className={muted}>arrives late</text>}

          {visits.map((v) => {
            const left = x(v.start) - 14;
            const width = x(v.end) - x(v.start) + 28;
            return (
              <g key={v.start} className={moving && index !== 2 ? "k-fade" : undefined}>
                <rect x={left} y={126} width={width} height={32} rx={10} className={index === 2 ? "fill-plate stroke-edge" : "fill-(--accent-tint) stroke-accent"} />
                <text data-visit="" x={left + width / 2} y={146} textAnchor="middle" className={ink}>{label(v, visits.length === 1)}</text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
