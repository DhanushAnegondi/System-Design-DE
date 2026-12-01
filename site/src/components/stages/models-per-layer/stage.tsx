"use client";

// Five places, one chip per message in the place it has after the arrivals so far. Plain boxes, desk and phone alike.
import { useStep } from "@/player/provider";
import { computed, PLACES } from "./scenes";
import { Simulated } from "@/components/proto/readouts/simulated";

export function LayersStage() {
  const step = useStep();
  const count = step ? step.index + 1 : 0;
  const run = count ? computed.steps[count - 1] : undefined;
  const placed = run ? PLACES.reduce((n, p) => n + p.ids(run).length, 0) : 0;
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col gap-2">
      <Simulated />
      {PLACES.map((place) => (
        <div key={place.id} data-place={place.id} className="flex min-h-11 flex-wrap items-center gap-2 rounded-md border border-edge bg-plate px-3 py-2 font-mono text-mono-sm">
          <span className="w-28 font-medium">{place.label}</span>
          {run && place.ids(run).map((id) => (
            <span key={id} data-message="" className="rounded-sm border border-accent bg-(--accent-tint) px-2 py-0.5">{id}</span>
          ))}
        </div>
      ))}
      <p className="text-center font-mono text-mono-sm" role="status">
        {run ? `${count} messages in, ${placed} placed. Silver revenue total ${run.total}.` : "No message has arrived yet."}
      </p>
    </div>
  );
}
