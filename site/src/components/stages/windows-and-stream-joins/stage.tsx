"use client";

// The same four rides on one time line. The step picks the join; the shading shows how far that join looks.
// Every mark has a fixed place, so only fills and words change while stepping.
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { at, clock, matched, matches, RIDES, type Mode, type Ride } from "./rules";
import { MOMENTS } from "./scenes";

const x = (t: number) => 34 + (t - at(8, 0)) * 9.5;
const TOP = 24;
const ROW = 48;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
const fade = "motion-safe:transition-opacity motion-safe:duration-500";

function verdict(mode: Mode | undefined, ride: Ride) {
  if (ride.paid === null) return mode ? "no payment, so no row" : "no payment";
  if (!mode) return `paid ${clock(ride.paid)}`;
  const later = `${ride.paid - ride.ended} min later`;
  if (matches(mode, ride)) return `match: paid ${later}`;
  return mode === "window" ? "missed: two different slots" : `no match: paid ${later}`;
}

export function JoinStage() {
  const step = useStep();
  const m = step ? MOMENTS[step.index] : undefined;
  const mode = m?.mode;
  const status = mode ? `Matched: ${matched(mode)} of ${RIDES.length}` : "no join chosen yet";
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <div className="flex justify-center">
        <Simulated />
      </div>
      <p className="m-0! text-center font-mono text-mono-sm">dot: ride ends. ring: payment.</p>
      <svg viewBox={`0 0 340 ${TOP + RIDES.length * ROW}`} className="block w-full" role="img" aria-label={`${status}. ${RIDES.map((r) => `${r.id} ended ${clock(r.ended)}: ${verdict(mode, r)}`).join(". ")}.`}>
        {/* The window join's slots, 08:00 to 08:10 and so on. */}
        <g className={fade} opacity={mode === "window" ? 1 : 0}>
          {[0, 10, 20].map((from) => (
            <rect key={from} x={x(at(8, from)) + 1} y={TOP - 4} width={93} height={RIDES.length * ROW} rx={8} className="fill-plate stroke-edge" />
          ))}
        </g>
        {[0, 10, 20, 30].map((minute) => (
          <text key={minute} x={x(at(8, minute))} y={12} textAnchor="middle" className={muted}>{clock(at(8, minute))}</text>
        ))}
        {RIDES.map((ride, i) => {
          const y = TOP + i * ROW;
          const hit = !!mode && matches(mode, ride);
          return (
            <g key={ride.id} data-ride={`${ride.id}:${mode ? (hit ? "match" : "no") : "waiting"}`}>
              <text x={4} y={y + 15} className={ink}>{ride.id}</text>
              {/* The interval join's reach: the ride's end to 10 minutes after it. */}
              <rect x={x(ride.ended)} y={y + 3} width={95} height={16} rx={8} className={`fill-plate stroke-edge ${fade}`} opacity={mode === "interval" ? 1 : 0} />
              {ride.paid !== null && (
                <rect x={x(ride.ended)} y={y + 8} width={x(ride.paid) - x(ride.ended)} height={6} rx={3} className={`fill-accent ${fade}`} opacity={hit ? 1 : 0} />
              )}
              <circle cx={x(ride.ended)} cy={y + 11} r={5} className="fill-ink" />
              {ride.paid !== null && <circle cx={x(ride.paid)} cy={y + 11} r={5} strokeWidth={2} className="fill-background stroke-ink" />}
              <text x={34} y={y + 34} className={hit ? ink : muted}>{`${clock(ride.ended)}: ${verdict(mode, ride)}`}</text>
            </g>
          );
        })}
      </svg>
      <div className="rounded-md border border-edge bg-plate p-2 font-mono text-mono-sm">
        <p className="m-0! font-semibold" data-matched="">{status}</p>
        <p className="m-0! min-h-[2lh]">{m ? `Memory: ${m.keeps}` : "Press next to try the first join."}</p>
      </div>
    </div>
  );
}
