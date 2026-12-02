"use client";

// Two clocks in one picture: across is when a ride ended, down is the order the messages arrived. The only moving part
// is the watermark bar. Bars are filled rects: the drawing has no connector.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { clock, replay, type Slot } from "./rules";
import { ARRIVALS } from "./scenes";

const x = (minute: number) => 34 + (minute + 2) * 17.8;
const y = (row: number) => 52 + row * 22;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
const say = (slot?: Slot) => (!slot ? "no events yet" : slot.result === null ? `counting ${slot.count}` : `result ${slot.result}, ${slot.deleted ? "deleted" : "still kept"}`);

export function WatermarkStage() {
  const step = useStep();
  const [lateness, setLateness] = useState("0");
  const shown = ARRIVALS.slice(0, step ? step.index + 1 : 0);
  const { watermark, windows, dropped } = replay(shown, { size: 5, bound: 2, lateness: Number(lateness) });
  const mark = watermark === null ? "none yet" : clock(watermark);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <Segmented label="Allowed lateness" variant="pills" value={lateness} onChange={setLateness} options={[{ value: "0", label: "none" }, { value: "5", label: "5 minutes" }]} />
      <Simulated />
      <svg viewBox="0 0 340 228" className="block w-full" role="img" aria-label={`Watermark ${mark}. ${shown.length} of 8 events have arrived.${dropped.length ? ` Dropped: ${dropped.join(" ")}.` : ""}`}>
        <text x={1} y={11} className={muted}>event time, left to right</text>
        {[0, 5, 10].map((from) => (
          <g key={from}>
            <rect x={x(from) + 1} y={36} width={5 * 17.8 - 2} height={176} rx={6} className="fill-plate stroke-edge" />
            <text x={x(from) + 4} y={31} className={muted}>{`from ${clock(from)}`}</text>
          </g>
        ))}
        {ARRIVALS.map(({ id, at }, i) => {
          const lost = dropped.includes(id);
          return (
            <g key={id}>
              <text x={1} y={y(i) + 4} className={muted}>{id}</text>
              {i < shown.length ? (
                <g data-event={lost ? "dropped" : "counted"}>
                  <circle cx={x(at)} cy={y(i)} r={5} className={lost ? "fill-plate stroke-(--status-fail-text)" : "fill-ink"} />
                  <text x={x(at) + (at > 9 ? -9 : 9)} y={y(i) + 4} textAnchor={at > 9 ? "end" : "start"} className={ink}>{lost ? `${clock(at)} dropped` : clock(at)}</text>
                </g>
              ) : null}
            </g>
          );
        })}
        {watermark === null ? null : (
          <g style={{ transform: `translateX(${x(watermark)}px)` }} className="motion-safe:transition-transform motion-safe:duration-700">
            <rect x={-1} y={36} width={2} height={178} className="fill-accent" />
            <text x={0} y={225} textAnchor="middle" className="fill-ink font-mono text-[11px] font-semibold">watermark</text>
          </g>
        )}
      </svg>
      <dl className="m-0! grid w-full grid-cols-[9.5rem_1fr] gap-x-2 gap-y-1 rounded-md border border-edge bg-plate p-2 font-mono text-mono-sm [&_dd]:m-0!">
        <dt>Watermark</dt>
        <dd data-watermark="">{mark}</dd>
        <dt>08:00 window</dt>
        <dd data-first="">{say(windows[0])}</dd>
        <dt>08:05 window</dt>
        <dd data-second="">{say(windows[5])}</dd>
        <dt>Dropped</dt>
        <dd data-dropped="">{dropped.join(" ") || "none"}</dd>
      </dl>
    </div>
  );
}
