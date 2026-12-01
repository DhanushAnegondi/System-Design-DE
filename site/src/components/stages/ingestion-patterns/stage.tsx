"use client";

// The same five moments of ride r7, and what the copy holds at 10:00 under the stepped method.
import { useStep } from "@/player/provider";
import { Simulated } from "@/components/proto/readouts/simulated";
import { BEFORE, MOMENTS, TIMELINE } from "./scenes";

const label = "text-muted-foreground";

export function RideStage() {
  const step = useStep();
  const now = step ? MOMENTS[step.index] : undefined;
  const wrong = now?.r7.includes("wrongly");
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-3 font-mono text-mono-sm">
      <Simulated />
      <ol aria-label="What happens to the rides" className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        {TIMELINE.map(([time, what]) => (
          <li key={time} className="contents">
            <span className={label}>{time}</span>
            <span>{what}</span>
          </li>
        ))}
      </ol>
      <dl className="grid min-h-38 grid-cols-[auto_minmax(0,1fr)] content-start gap-x-4 gap-y-1 rounded-md border border-edge px-3 py-3">
        <dt className={label}>method</dt>
        <dd data-method="" className="text-ink">{now ? now.method : "none yet"}</dd>
        <dt className={label}>arrives</dt>
        <dd data-arrives="">{now ? now.arrives : "only the 09:00 pickup so far"}</dd>
        <dt className={label}>copy r7</dt>
        <dd data-r7="" className={wrong ? "text-accent" : "text-ink"}>{now ? now.r7 : BEFORE.r7}</dd>
        <dt className={label}>copy r8</dt>
        <dd data-r8="">{now ? now.r8 : BEFORE.r8}</dd>
        <dt className={label}>saw 3.00</dt>
        <dd data-saw="">{now ? now.saw : "not asked yet"}</dd>
      </dl>
      <p data-note="" className={`min-h-15 ${label}`}>{now?.note}</p>
    </div>
  );
}
