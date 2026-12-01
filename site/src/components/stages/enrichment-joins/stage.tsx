"use client";

// One late ride and what each join puts beside it. The value being joined travels from where it lives (the price
// history above, the payment stream below) into the ride's result. One column, so the drawing fits a phone.
import type { CSSProperties } from "react";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { usePlayer, useStep } from "@/player/provider";
import { asked, asOf, capture, late, MOMENTS, paid, time, type Slot } from "./scenes";
import "../kafka-partitions-offsets-groups/activity.css";
import { Simulated } from "@/components/proto/readouts/simulated";

const MOVE = 1300;
const WIDTH = 340;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";

// Row tops. Each plate has a 28 px title line, then 26 px rows.
const HISTORY = [32, 58];
const RIDE = 96;
// Temporal sits above static: its row arrives after static is filled and must not slide over it.
const SLOTS: Record<Slot, number> = { static: 218, temporal: 192, payment: 244 };
const STREAM = 306;
const HEIGHT = STREAM + 34;

const versions = capture.prices.map((p) => `${p.cents_per_minute} cents a minute from ${time(p.valid_from)}`);
const version = (cents: number | null) => capture.prices.findIndex((p) => p.cents_per_minute === cents);
const SOURCE: Record<Slot, number> = { static: HISTORY[version(asked.cents_per_minute)], temporal: HISTORY[version(asOf.cents_per_minute)], payment: STREAM };
const LABEL: Record<Slot, string> = { static: "static price", temporal: "temporal price", payment: "payment" };
const VALUE: Record<Slot, string> = {
  static: `${asked.cents_per_minute}, so ${asked.cents} cents`,
  temporal: `${asOf.cents_per_minute}, so ${asOf.cents} cents`,
  payment: `paid ${paid}`,
};

function Plate({ y, height, title }: { y: number; height: number; title: string }) {
  return (
    <>
      <rect x={8.5} y={y + 0.5} width={WIDTH - 17} height={height} rx={12} className="fill-plate stroke-edge" />
      <text x={20} y={y + 18} className={muted}>{title}</text>
    </>
  );
}

function Row({ y, children, on }: { y: number; children: string; on?: boolean }) {
  return (
    <>
      <rect x={20} y={y} width={300} height={22} rx={6} className={on ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
      <text x={30} y={y + 15} className={ink}>{children}</text>
    </>
  );
}

export function RideStage() {
  const step = useStep();
  const { speed } = usePlayer();
  const index = step ? step.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const now = index ? MOMENTS[index - 1] : undefined;
  const filled = now?.filled ?? [];
  const slots = Object.keys(SLOTS) as Slot[];

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <Simulated />
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mx-auto block w-full" role="img" data-moving={moving ? "" : undefined} aria-label={`${now?.title ?? "Before the ride arrives"}. ${slots.map((s) => `${LABEL[s]}: ${filled.includes(s) ? VALUE[s] : "waiting"}`).join(". ")}.`}>
        <g key={index}>
          <Plate y={4} height={82} title="price history, zone north" />
          {versions.map((label, i) => <Row key={label} y={HISTORY[i]} on={!!now?.moves && SOURCE[now.moves] === HISTORY[i]}>{label}</Row>)}

          <Plate y={RIDE} height={58} title={`ride ${late.ride}: ${late.minutes} minutes, zone ${late.zone}`} />
          <text x={30} y={RIDE + 40} className={ink}>{`ended ${time(late.ended)}`}</text>
          <text x={310} y={RIDE + 40} textAnchor="end" className={ink}>{`handled ${time(late.handled)}`}</text>

          <Plate y={164} height={110} title={`joined to ride ${late.ride}`} />

          <Plate y={278} height={58} title="payment stream" />
          <Row y={STREAM} on={now?.moves === "payment"}>{`${late.ride} paid ${paid}`}</Row>

          {slots.map((slot) => {
            const full = filled.includes(slot);
            const arrives = moving && now?.moves === slot;
            const y = SLOTS[slot];
            return (
              <g
                key={slot} data-slot={slot} className={arrives ? "k-move" : undefined} transform={`translate(0 ${y})`}
                style={arrives ? ({ "--from": `translate(0px, ${SOURCE[slot]}px)`, transform: `translate(0px, ${y}px)`, animationDuration: `${MOVE / speed}ms` } as CSSProperties) : undefined}
              >
                <rect x={20} width={300} height={22} rx={6} strokeDasharray={full ? undefined : "4 3"} className={now?.moves === slot ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
                <text x={30} y={15} className={full ? ink : muted}>{`${LABEL[slot]}: ${full ? VALUE[slot] : "waiting"}`}</text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
