"use client";

// Three workers side by side, so it fits a phone. Station rows sit on top, rides under them. A mark keeps its
// identity from step to step, so a move is seen as travel; nothing moves at rest or under reduced motion.
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { HOW, MOMENTS, ridePlaces, stationPlaces } from "./scenes";

const WIDTH = 340;
const BOX = 108;
const HEIGHT = 190;
const column = (worker: number) => 2 + worker * (BOX + 6);
const muted = "fill-muted-foreground font-mono text-[11px]";
const move = "motion-safe:transition-[transform,opacity] motion-safe:duration-1000";

const chip = (letter: string, lit: boolean) => (
  <>
    <rect width={22} height={20} rx={5} className={lit ? "fill-(--accent-tint) stroke-accent" : "fill-ground stroke-edge"} />
    <text x={11} y={14} textAnchor="middle" className="fill-ink font-mono text-[11px]">{letter}</text>
  </>
);

export function JoinStage() {
  const step = useStep();
  const index = step ? step.index + 1 : 0;
  const rides = ridePlaces(index);
  const stations = stationPlaces(index);
  const held = (list: { station: string; worker: number; slot: number; shown?: boolean }[], worker: number) =>
    list.filter((m) => m.worker === worker && m.shown !== false).sort((a, b) => a.slot - b.slot).map((m) => m.station).join(" ");

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <Simulated />
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="block w-full"
        role="img"
        aria-label={`${index ? MOMENTS[index - 1].title : "Rides and stations spread over three workers"}. ${[0, 1, 2].map((w) => `Worker ${w + 1} holds stations ${held(stations, w)} and rides from ${held(rides, w)}`).join(". ")}.`}
      >
        {[0, 1, 2].map((worker) => (
          <g key={worker}>
            <rect x={column(worker) + 0.5} y={0.5} width={BOX - 1} height={160} rx={10} className="fill-plate stroke-edge" />
            <text x={column(worker) + 8} y={16} className={muted}>{`worker ${worker + 1}`}</text>
            <text x={column(worker) + 8} y={34} className={muted}>stations</text>
            <text x={column(worker) + 8} y={108} className={muted}>rides from</text>
          </g>
        ))}
        {stations.map((s) => (
          <g
            key={`${s.station}${s.copy}`}
            data-station={s.shown ? "" : undefined}
            data-worker={s.worker}
            data-slot={s.slot}
            className={move}
            style={{ transform: `translate(${column(s.worker) + 8 + (s.slot % 4) * 24}px, ${40 + Math.floor(s.slot / 4) * 24}px)`, opacity: s.shown ? 1 : 0 }}
          >
            {chip(s.station, index === 1)}
          </g>
        ))}
        {rides.map((r) => (
          <g key={r.id} data-ride="" data-worker={r.worker} data-slot={r.slot} className={move} style={{ transform: `translate(${column(r.worker) + 8 + r.slot * 24}px, 114px)` }}>
            {chip(r.station, index > 1)}
          </g>
        ))}
        <text data-how="" x={WIDTH / 2} y={HEIGHT - 8} textAnchor="middle" className="fill-ink font-mono text-[12px]">{HOW[index]}</text>
      </svg>
    </div>
  );
}
