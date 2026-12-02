"use client";

// One night at a time: what staging holds, what billing reads from main, what it would read if the load wrote
// straight to main, and the audit verdict. Plain boxes: no connector.
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { FRAMES } from "./scenes";

const box = "rounded-md border border-edge bg-plate p-2 font-mono text-mono-sm";
const label = "m-0! mb-1! text-muted-foreground";
// Two lines tall at every step, so Next never moves down.
const value = "m-0! min-h-10 text-ink";

export function PublishStage() {
  const step = useStep();
  const frame = FRAMES[step ? step.index + 1 : 0];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <div className="flex justify-center">
        <Simulated />
      </div>
      <div className={box}>
        <p className={label}>Staging, where nobody reads</p>
        <p data-staging="" className={value}>{frame.staging}</p>
      </div>
      <div className={box}>
        <p className={label}>Main, what billing reads</p>
        <p data-main="" className={value}>{frame.main}</p>
      </div>
      <div className={box}>
        <p className={label}>Without staging, what billing reads</p>
        <p data-direct="" className={value}>{frame.direct}</p>
      </div>
      <div className={box}>
        <p className={label}>Audit verdict</p>
        <p data-verdict="" className="m-0! text-ink">{frame.verdict}</p>
      </div>
    </div>
  );
}
