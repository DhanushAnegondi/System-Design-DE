"use client";

// One change to the ride record at a time: what each reader gets, and the decision. Plain boxes: no connector.
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { CHANGES, FRAMES } from "./scenes";

const box = "rounded-md border border-edge bg-plate p-2 font-mono text-mono-sm";
const label = "m-0! mb-1! text-muted-foreground";
// Two lines tall at every step, so Next never moves down.
const result = "m-0! min-h-10 text-ink";

export function ChangeStage() {
  const step = useStep();
  const frame = FRAMES[step ? step.index + 1 : 0];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <div className="flex justify-center">
        <Simulated />
      </div>
      <div className={box}>
        <p className={label}>The change</p>
        <p data-change="" className="m-0! text-ink">{frame.change}</p>
        <p data-what="" className="m-0! text-muted-foreground">{frame.what}</p>
      </div>
      <div className={box}>
        <p className={label}>Old reader, new data</p>
        <p data-old="" className={result}>{frame.old}</p>
      </div>
      <div className={box}>
        <p className={label}>New reader, old data</p>
        <p data-new="" className={result}>{frame.fresh}</p>
      </div>
      <div className={box}>
        <p className={label}>Decision</p>
        <p data-decision="" className="m-0! text-ink">{frame.decision}</p>
      </div>
      <ol className="m-0! flex list-none gap-1 p-0!">
        {frame.decided.map((decision, i) => (
          <li
            key={i}
            data-decided=""
            className={`m-0! flex min-h-10 flex-1 flex-col rounded-sm border px-1 py-1 text-center font-mono text-mono-sm motion-safe:transition-colors motion-safe:duration-500 ${
              i === frame.current ? "border-accent text-ink" : decision ? "border-ink text-ink" : "border-edge text-muted-foreground opacity-30"
            }`}
          >
            <span>{i + 1} {CHANGES[i].tag}</span>
            <span>{decision}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
