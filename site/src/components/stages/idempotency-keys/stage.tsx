"use client";

// A sender above, the ledger's key column below. On a step forward a delivered request is seen to travel to the
// row with its key. One column, so the same drawing fits a phone.
import type { CSSProperties } from "react";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { threadPath } from "@/components/proto/thread/geometry";
import { usePlayer, useStep } from "@/player/provider";
import { scene, type KeyFrame } from "./scenes";
import "../kafka-partitions-offsets-groups/activity.css";
import { Simulated } from "@/components/proto/readouts/simulated";

const MOVE = 1300;
const WIDTH = 340;
const ROW_Y = 150;
const PITCH = 34;
const HEIGHT = 296;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
const accented = "fill-accent font-mono text-[11px] font-medium";

const WORDS = { inserted: "1 row inserted", refused: "0 rows: key already there", "no reply": "reply lost", waiting: "waiting for the open transaction" };

function Request({ frame, moving, speed }: { frame: KeyFrame; moving: boolean; speed: number }) {
  const { send, rows } = frame;
  if (!send) return <text x={WIDTH / 2} y={58} textAnchor="middle" className={muted}>nothing to send</text>;
  const accent = send.outcome !== "inserted";
  const travels = moving && (send.outcome === "inserted" || send.outcome === "refused");
  const target = ROW_Y + rows.findIndex((r) => r.key === send.key) * PITCH;
  return (
    <>
      <g data-send={send.outcome} transform="translate(20 40)">
        <rect width={300} height={26} rx={6} className={accent ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
        <text x={10} y={17} className={ink}>{send.key}</text>
        <text x={290} y={17} textAnchor="end" className={ink}>{send.points}</text>
      </g>
      {travels && (
        <g className="k-move" opacity={0.28} style={{ "--from": "translate(20px, 40px)", transform: `translate(20px, ${target}px)`, animationDuration: `${MOVE / speed}ms` } as CSSProperties}>
          <rect width={300} height={26} rx={6} className="fill-accent" />
        </g>
      )}
      <text x={WIDTH / 2} y={86} textAnchor="middle" className={accent ? accented : muted}>{WORDS[send.outcome]}</text>
    </>
  );
}

/** `height`: a caller that stops before the later frames can cut the empty rows off the ledger. */
export function KeysStage({ height = HEIGHT }: { height?: number }) {
  const step = useStep();
  const { speed } = usePlayer();
  const index = step ? step.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const frame = scene.frames[index];
  const held = frame.rows.map((r) => `${r.key} ${r.points}${r.open ? " not committed" : ""}`).join(", ");
  const sent = frame.send ? `${frame.send.by} sends ${frame.send.key}: ${WORDS[frame.send.outcome]}. ` : "";

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[36rem] flex-col gap-2">
      {/* The run only sends the same award twice; the lost reply is not from it. Held in place on every step. */}
      <div className={frame.send?.outcome === "no reply" ? "" : "invisible"}>
        <Simulated />
      </div>
      <svg viewBox={`0 0 ${WIDTH} ${height}`} className="mx-auto block w-full" role="img" data-moving={moving ? "" : undefined} aria-label={`${frame.title}. ${sent}Ledger: ${held}.`}>
        <g key={index}>
          <text x={WIDTH / 2} y={22} textAnchor="middle" className={ink}>{frame.send?.by ?? "job"}</text>
          <path d={threadPath({ x: WIDTH / 2, y: 92 }, { x: WIDTH / 2, y: 108 }, WIDTH / 2, "y")} className="fill-none stroke-lo [stroke-dasharray:2_3]" />
          <rect x={8.5} y={108.5} width={WIDTH - 17} height={height - 117} rx={12} className="fill-plate stroke-edge" />
          <text x={30} y={132} className={muted}>idempotency_key (unique)</text>
          <text x={310} y={132} textAnchor="end" className={muted}>points</text>
          {frame.rows.map((r, i) => (
            <g key={r.key} data-row={r.key} data-open={r.open ? "" : undefined} transform={`translate(20 ${ROW_Y + i * PITCH})`}>
              <rect width={300} height={26} rx={6} strokeDasharray={r.open ? "4 3" : undefined} className={frame.send?.key === r.key ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
              <text x={10} y={17} className={ink}>{r.key}</text>
              <text x={290} y={17} textAnchor="end" className={ink}>{r.points}</text>
              {r.open && <text x={240} y={17} textAnchor="end" className={muted}>open</text>}
            </g>
          ))}
          <Request frame={frame} moving={moving} speed={speed} />
        </g>
      </svg>
    </div>
  );
}
