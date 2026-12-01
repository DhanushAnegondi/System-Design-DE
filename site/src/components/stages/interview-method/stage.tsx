"use client";

// Six steps on the left, the board on the right. A curved thread joins the board to each step already covered;
// the accent thread bends to the current one and carries what that step leaves behind.
import { useSyncExternalStore } from "react";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { portAt, TIMING } from "@/components/proto/thread/geometry";
import { FlowItem, Thread, ThreadStage } from "@/components/proto/thread/thread";
import { usePlayer, useStep } from "@/player/provider";
import { scene, STEPS } from "./scenes";

const ROW = { h: 36, pitch: 52 };
const HEIGHT = ROW.pitch * (STEPS.length - 1) + ROW.h + 2;
const MOVE = TIMING.travel + 200;

const narrowQuery = () => window.matchMedia?.("(max-width: 639px)");
const watchWidth = (changed: () => void) => {
  const query = narrowQuery();
  query?.addEventListener("change", changed);
  return () => query?.removeEventListener("change", changed);
};

export function MethodStage() {
  const step = useStep();
  const { speed, status } = usePlayer();
  const index = step ? step.index + 1 : 0;
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const narrow = useSyncExternalStore(watchWidth, () => narrowQuery()?.matches ?? false, () => false);
  const frame = scene.frames[index];

  const width = narrow ? 340 : 640;
  const row = narrow ? 96 : 170;
  const board = { x: narrow ? 124 : 270, w: narrow ? 215 : 369 };
  const mid = (i: number) => i * ROW.pitch + ROW.h / 2 + 1;
  const from = (i: number) => ({ x: board.x, y: portAt(HEIGHT / 2, i, STEPS.length, 12) });
  const to = (i: number) => ({ x: row, y: mid(i) });
  const label = `${scene.name}: ${frame.title}. Steps covered: ${STEPS.slice(0, frame.seen).join(", ") || "none"}. Board, ${frame.title_}: ${frame.lines.join("; ")}.`;

  return (
    <div className="mx-auto w-full min-w-0 max-w-[40rem]">
      <ThreadStage label={label} viewBox={`0 0 ${width} ${HEIGHT}`} className="block w-full" rate={speed} paused={status === "paused"}>
        {STEPS.map((name, i) => {
          const now = frame.at_ === i;
          const seen = i < frame.seen;
          return (
            <g key={name} data-step={name} data-now={now ? "" : undefined}>
              <rect x={1} y={i * ROW.pitch + 1} width={row - 1} height={ROW.h} rx={8} strokeDasharray={seen ? undefined : "4 3"} className={now ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
              <text x={10} y={mid(i) + 4} className={`font-mono text-[12px] ${now ? "fill-accent font-medium" : seen ? "fill-ink" : "fill-muted-foreground"}`}>
                {`${i + 1} ${name}`}
              </text>
              {now && frame.zoom && !narrow && (
                <text x={row - 10} y={mid(i) + 4} textAnchor="end" className="fill-accent font-mono text-[11px]">
                  zoom
                </text>
              )}
            </g>
          );
        })}

        <rect x={board.x} y={1} width={board.w} height={HEIGHT - 2} rx={12} strokeWidth={frame.zoom ? 2 : 1} className={`fill-plate ${frame.zoom ? "stroke-accent" : "stroke-edge"}`} />
        <text x={board.x + 12} y={26} className="fill-muted-foreground font-mono text-[11px]">
          {frame.title_}
        </text>
        {frame.lines.map((line, i) => (
          <text key={line} x={board.x + 12} y={60 + i * 30} xmlSpace="preserve" className="fill-ink font-mono text-[11px] whitespace-pre sm:text-[13px]">
            {line}
          </text>
        ))}

        {STEPS.slice(0, frame.seen).map((name, i) => i !== frame.at_ && <Thread key={name} feed from={from(i)} to={to(i)} />)}
        {frame.at_ !== null && (
          <Thread from={from(2.5)} to={to(frame.at_)} snap={!moving}>
            {moving && frame.token && <FlowItem key={index} label={frame.token} />}
          </Thread>
        )}
      </ThreadStage>
      <p className="mt-2 text-center font-mono text-mono-sm text-muted-foreground">Assumed numbers.</p>
    </div>
  );
}
