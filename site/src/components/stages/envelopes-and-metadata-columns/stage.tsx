"use client";

// One record at a time (context beside payload) and the table the loader keeps. A kept payment travels from the
// record into its row; a repeat or a conflict lights the row it collided with. One column, so it fits a phone.
import type { CSSProperties } from "react";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { usePlayer, useStep } from "@/player/provider";
import { MOMENTS, PAYMENTS, RECORDS, totalLine } from "./scenes";
import "../kafka-partitions-offsets-groups/activity.css";

const MOVE = 1300;
const WIDTH = 340;
const PITCH = 26;
const RECORD_Y = 4;
const NOTE_Y = 110;
const TABLE_Y = 124;
const PLATE = 52 + PAYMENTS.length * PITCH + 26;
const HEIGHT = TABLE_Y + PLATE + 4;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
const accented = "fill-accent font-mono text-[11px] font-medium";
const rowY = (i: number) => TABLE_Y + 48 + i * PITCH;

export function DeliveryStage() {
  const step = useStep();
  const { speed } = usePlayer();
  const index = step ? step.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const now = index ? MOMENTS[index - 1] : undefined;
  const before = index > 1 ? MOMENTS[index - 2] : undefined;
  const record = now?.record === undefined ? undefined : RECORDS[now.record];
  const rows = now?.rows ?? 0;
  const note = now?.note ?? "nothing read yet";
  const total = totalLine(rows, now?.read ?? 0);
  // The last step has no single record: the plate says what is being read again.
  const [beside, value] = now && !record ? ["offsets 0 to 5, once more", "same headers, same values"] : ["waiting", "waiting"];

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mx-auto block w-full" role="img" data-moving={moving ? "" : undefined} aria-label={`${now?.title ?? "Before the first record"}. ${note}. Payment table: ${rows} rows, ${total}.`}>
        <g key={index}>
          <rect x={8.5} y={RECORD_Y + 0.5} width={WIDTH - 17} height={88} rx={12} className="fill-plate stroke-edge" />
          <text x={20} y={RECORD_Y + 18} className={muted}>{record ? `record at offset ${record.offset}` : "record on the payments topic"}</text>
          <rect x={20} y={RECORD_Y + 28} width={300} height={22} rx={6} className="fill-plate stroke-edge" />
          <text x={30} y={RECORD_Y + 43} className={ink}>{record ? `beside it: ${record.id}, ${record.producer ? `producer ${record.producer}` : "no producer"}` : beside}</text>
          <rect x={20} y={RECORD_Y + 56} width={300} height={22} rx={6} className="fill-plate stroke-edge" />
          <text x={30} y={RECORD_Y + 71} className={ink}>{record ? `value: ride ${record.ride}, ${record.amount} cents` : value}</text>

          <text data-note="" x={WIDTH / 2} y={NOTE_Y} textAnchor="middle" className={now ? accented : muted}>{note}</text>

          <rect x={8.5} y={TABLE_Y + 0.5} width={WIDTH - 17} height={PLATE} rx={12} className="fill-plate stroke-edge" />
          <text x={20} y={TABLE_Y + 18} className={muted}>payment table the loader keeps</text>
          <text x={30} y={TABLE_Y + 38} className={muted}>event</text>
          <text x={90} y={TABLE_Y + 38} className={muted}>cents</text>
          <text x={150} y={TABLE_Y + 38} className={muted}>producer</text>
          <text x={255} y={TABLE_Y + 38} className={muted}>offset</text>
          {PAYMENTS.slice(0, rows).map((p, i) => {
            const arrives = moving && i >= (before?.rows ?? 0);
            const lit = arrives || now?.hit === p.id;
            return (
              <g
                key={p.id} data-payment={p.id} className={arrives ? "k-move" : undefined} transform={`translate(20 ${rowY(i)})`}
                style={arrives ? ({ "--from": `translate(20px, ${RECORD_Y + 56}px)`, transform: `translate(20px, ${rowY(i)}px)`, animationDuration: `${MOVE / speed}ms` } as CSSProperties) : undefined}
              >
                <rect width={300} height={22} rx={6} className={lit ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
                <text x={10} y={15} className={ink}>{p.id}</text>
                <text x={70} y={15} className={ink}>{p.amount}</text>
                <text x={130} y={15} className={ink}>{p.producer}</text>
                <text x={235} y={15} className={ink}>{p.offset}</text>
              </g>
            );
          })}
          <text data-total="" x={30} y={rowY(PAYMENTS.length) + 16} className={ink}>{total}</text>
        </g>
      </svg>
    </div>
  );
}
