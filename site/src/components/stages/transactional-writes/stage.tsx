"use client";

// Two places: what the job's open transaction holds, and what any other session can read. On the commit step the
// five rows travel together from the first to the second. One column, so the drawing fits a phone.
import type { CSSProperties } from "react";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { usePlayer, useStep } from "@/player/provider";
import { LABELS, MOMENTS, ORDER, type RowId } from "./scenes";
import "../kafka-partitions-offsets-groups/activity.css";

const MOVE = 1300;
const WIDTH = 340;
const PITCH = 26;
const PLATE = 28 + ORDER.length * PITCH + 4;
const JOB_Y = 4;
const READER_Y = JOB_Y + PLATE + 46;
const HEIGHT = READER_Y + PLATE + 4;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
const accented = "fill-accent font-mono text-[11px] font-medium";

const rowY = (top: number, id: RowId) => top + 28 + ORDER.indexOf(id) * PITCH;

export function BillStage() {
  const step = useStep();
  const { speed } = usePlayer();
  const index = step ? step.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const now = index ? MOMENTS[index - 1] : undefined;
  const before = index > 1 ? MOMENTS[index - 2] : undefined;
  const job = now?.job ?? [];
  const reader = now?.reader ?? [];
  const note = now?.note ?? "nothing written yet";

  const rows = (side: "job" | "reader", top: number, ids: RowId[]) => (
    <g data-side={side}>
      {ids.map((id) => {
        // A row that has just appeared here comes from the job above it, or at the commit from the open transaction.
        const arrives = moving && !(before?.[side] ?? []).includes(id);
        const from = side === "reader" ? rowY(JOB_Y, id) : rowY(top, id) - 20;
        return (
          <g
            key={id} data-row={id} className={arrives ? "k-move" : undefined} transform={`translate(20 ${rowY(top, id)})`}
            style={arrives ? ({ "--from": `translate(20px, ${from}px)`, transform: `translate(20px, ${rowY(top, id)}px)`, animationDuration: `${MOVE / speed}ms` } as CSSProperties) : undefined}
          >
            <rect width={300} height={22} rx={6} strokeDasharray={side === "job" ? "4 3" : undefined} className={arrives ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
            <text x={10} y={15} className={ink}>{LABELS[id]}</text>
          </g>
        );
      })}
    </g>
  );
  const plate = (top: number, name: string, empty: boolean) => (
    <>
      <rect x={8.5} y={top + 0.5} width={WIDTH - 17} height={PLATE} rx={12} className="fill-plate stroke-edge" />
      <text x={20} y={top + 19} className={muted}>{name}</text>
      {empty && <text x={WIDTH / 2} y={top + PLATE / 2 + 12} textAnchor="middle" className={muted}>no rows</text>}
    </>
  );

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mx-auto block w-full" role="img" data-moving={moving ? "" : undefined} aria-label={`${now?.title ?? "Before the job begins"}. ${note}. In the open transaction: ${job.length} rows. Readable by others: ${reader.length} rows.`}>
        <g key={index}>
          {plate(JOB_Y, "the job's open transaction", job.length === 0)}
          <text data-note="" x={WIDTH / 2} y={JOB_Y + PLATE + 27} textAnchor="middle" className={now?.refused || note === "committed" ? accented : muted}>{note}</text>
          {plate(READER_Y, "what another session reads", reader.length === 0)}
          {rows("job", JOB_Y, job)}
          {rows("reader", READER_Y, reader)}
        </g>
      </svg>
    </div>
  );
}
