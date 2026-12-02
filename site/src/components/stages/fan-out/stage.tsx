"use client";

// The list at the top, the workers under it, two paths below them, and the manifest where they meet again.
// Records travel the threads one move at a time: out to the workers, the bad one aside, then home to the manifest.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { Simulated } from "@/components/proto/readouts/simulated";
import { FlowItem, Thread, ThreadStage } from "@/components/proto/thread/thread";
import { usePlayer, useStep } from "@/player/provider";
import { clock, CONNECTIONS, DEADLINE, endsAt, START, WIDTHS, ZONES, type Width } from "./scenes";

const MOVE = 1500;
const W = 340;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
// Workers drawn as dots: columns, dot size and pitch for each width.
const DOTS: Record<Width, [cols: number, size: number, pitch: number]> = { "1": [1, 12, 16], "16": [16, 10, 15], "128": [32, 5, 8] };

function box(x: number, y: number, w: number, h: number, live: boolean) {
  return <rect x={x} y={y} width={w} height={h} rx={10} className={live ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />;
}

export function FanOutStage() {
  const step = useStep();
  const { speed } = usePlayer();
  const [width, setWidth] = useState<Width>("16");
  const index = step ? step.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;

  const n = Number(width);
  const over = n > CONNECTIONS;
  const connections = over ? `needs ${n}, the database allows ${CONNECTIONS}` : `${n} of ${CONNECTIONS} connections`;
  const [loaded, quarantined] =
    index === 0 ? ["waiting", "waiting"] : index === 1 ? ["working", "waiting"] : over ? ["incomplete", "incomplete"] : [`${ZONES - 1} files`, "1 file"];
  const late = endsAt(width) > DEADLINE;
  const manifest =
    index < 2
      ? [`${ZONES} zones expected`, "no outcomes yet"]
      : index === 2
        ? [`${ZONES} zones expected`, over ? "some outcomes are missing" : "each outcome is written down"]
        : over
        ? ["some zones have no outcome", "nothing is published"]
        : [`${ZONES - 1} loaded + 1 quarantined = ${ZONES}`, late ? `published ${clock(endsAt(width))}, after ${clock(DEADLINE)}` : `published about ${clock(endsAt(width))}`];
  const [cols, size, pitch] = DOTS[width];
  const items = (label: string) => moving && <FlowItem key={`${index}-${width}-${label}`} label={label} />;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[26rem] flex-col items-center gap-2">
      <Segmented label="How many run at once" variant="pills" value={width} onChange={(v) => setWidth(v as Width)} options={WIDTHS.map((v) => ({ value: v, label: v }))} />
      <ThreadStage
        axis="y"
        viewBox={`0 0 ${W} 330`}
        className="block w-full"
        rate={speed}
        data-moving={moving ? "" : undefined}
        label={`${ZONES} files, ${n} at once, ${connections}. Loaded: ${loaded}. Quarantine: ${quarantined}. Manifest: ${manifest.join(", ")}.`}
      >
        <Thread from={{ x: 170, y: 38 }} to={{ x: 170, y: 76 }} feed={index !== 1}>
          {index === 1 && items("file")}
        </Thread>
        <Thread from={{ x: 130, y: 160 }} to={{ x: 88, y: 196 }} feed />
        <Thread from={{ x: 210, y: 160 }} to={{ x: 252, y: 196 }} feed={index !== 2}>
          {index === 2 && items("bad file")}
        </Thread>
        <Thread from={{ x: 88, y: 240 }} to={{ x: 138, y: 274 }} feed={index !== 3 || over}>
          {index === 3 && !over && items("outcome")}
        </Thread>
        <Thread from={{ x: 252, y: 240 }} to={{ x: 202, y: 274 }} feed={index !== 3 || over}>
          {index === 3 && !over && items("outcome")}
        </Thread>

        {box(70, 1, 200, 36, index === 0)}
        <text x={170} y={23} textAnchor="middle" className={ink}>{`list: ${ZONES} zone files`}</text>

        {box(24, 76, W - 48, 84, index === 1)}
        <text x={170} y={92} textAnchor="middle" className={ink}>{`${n} at once`}</text>
        <g aria-hidden="true">
          {Array.from({ length: n }, (_, i) => (
            <rect key={i} x={170 - (cols * pitch) / 2 + (i % cols) * pitch + (pitch - size) / 2} y={100 + Math.floor(i / cols) * pitch} width={size} height={size} rx={2} className={over && i >= CONNECTIONS ? "fill-edge" : "fill-muted-foreground"} />
          ))}
        </g>
        <text data-connections="" x={170} y={150} textAnchor="middle" className={muted}>{connections}</text>

        {box(8, 196, 156, 44, index === 2 && !over)}
        <text x={86} y={214} textAnchor="middle" className={muted}>passes: load</text>
        <text data-loaded="" x={86} y={231} textAnchor="middle" className={ink}>{loaded}</text>
        {box(176, 196, 156, 44, index === 2)}
        <text x={254} y={214} textAnchor="middle" className={muted}>fails: quarantine</text>
        <text data-quarantined="" x={254} y={231} textAnchor="middle" className={ink}>{quarantined}</text>

        {box(8, 274, W - 16, 54, index === 3)}
        <text x={170} y={290} textAnchor="middle" className={muted}>manifest and join</text>
        {manifest.map((line, i) => (
          <text key={line} data-manifest="" x={170} y={306 + i * 15} textAnchor="middle" className={ink}>{line}</text>
        ))}
      </ThreadStage>
      <Simulated />
      <p className="text-center text-mono-sm text-muted-foreground">
        Estimated, assuming a {clock(START)} start, 3 minutes a file, one broken file, and a database that refuses a {CONNECTIONS + 1}st connection.
      </p>
    </div>
  );
}
