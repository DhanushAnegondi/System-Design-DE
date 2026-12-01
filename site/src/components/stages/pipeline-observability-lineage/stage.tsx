"use client";

// The failed night: the two attempt rows, the alert, the downstream list and the pages sent. Plain boxes: no connector.
import { useStep } from "@/player/provider";
import { FRAMES } from "./scenes";

// A box whose value this step changed takes the accent border (SA-5); the rest stay on the edge colour.
const box = "rounded-md border bg-plate p-2 font-mono text-mono-sm motion-safe:transition-colors motion-safe:duration-500";
const lit = (changed: boolean) => (changed ? "border-accent" : "border-edge");
const label = "m-0! mb-1! text-muted-foreground";

export function RunStage() {
  const step = useStep();
  const frame = FRAMES[step ? step.index + 1 : 0];
  const prev = FRAMES[step ? step.index : 0];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <div className={`${box} ${lit(frame.runs.join() !== prev.runs.join())}`}>
        <p className={label}>Runs of build_rides_clean, 28 Nov</p>
        {/* Two attempts, two lines each at most: Next does not move down. */}
        <ul data-runs="" className="m-0! flex min-h-[5.5rem] list-none sm:min-h-12 flex-col gap-1 p-0! text-ink">
          {frame.runs.map((line) => (
            <li key={line} className="m-0!">{line}</li>
          ))}
        </ul>
      </div>
      <div className={`${box} ${lit(frame.alert !== prev.alert)}`}>
        <p className={label}>The alert</p>
        <p data-alert="" className="m-0! text-ink">{frame.alert}</p>
      </div>
      <div className={`${box} ${lit(frame.downstream !== prev.downstream)}`}>
        <p className={label}>Downstream of rides_clean</p>
        <p data-downstream="" className="m-0! min-h-10 text-ink">{frame.downstream}</p>
      </div>
      <div className={`${box} ${lit(frame.pages.includes("this pass"))}`}>
        <p className={label}>Pages sent so far</p>
        <p data-pages="" className="m-0! text-ink">{frame.pages}</p>
      </div>
    </div>
  );
}
