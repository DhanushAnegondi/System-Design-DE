"use client";

// One moment of the simulated outage: the state, what happened to the calls and where the cursor stands.
import { useStep } from "@/player/provider";
import { MOMENTS } from "./scenes";
import { Simulated } from "@/components/proto/readouts/simulated";

const states = ["closed", "open", "half-open"];

export function BreakerStage() {
  const step = useStep();
  const now = step ? MOMENTS[step.index] : undefined;
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[26rem] flex-col items-center gap-3 text-center">
      <Simulated />
      <ul aria-label="Breaker states" className="grid w-full grid-cols-3 gap-2">
        {states.map((name) => {
          const on = now ? now.state.split(" ")[0] === name : name === "closed";
          return (
            <li key={name} aria-current={on || undefined} className={`rounded-md border px-2 py-2 font-mono text-mono-sm ${on ? "border-accent bg-(--accent-tint) text-ink" : "border-edge text-muted-foreground"}`}>
              {name}
            </li>
          );
        })}
      </ul>
      {now ? (
        <dl className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-left font-mono text-mono-sm">
          <dt className="text-muted-foreground">time</dt>
          <dd data-ticks="">{now.ticks}</dd>
          <dt className="text-muted-foreground">calls</dt>
          <dd data-calls="">{now.calls}</dd>
          <dt className="text-muted-foreground">state</dt>
          <dd data-state="" className="text-accent">{now.state}</dd>
          <dt className="text-muted-foreground">cursor</dt>
          <dd data-cursor="">{now.cursor}</dd>
        </dl>
      ) : (
        <p className="text-body text-muted-foreground">No call yet.</p>
      )}
    </div>
  );
}
