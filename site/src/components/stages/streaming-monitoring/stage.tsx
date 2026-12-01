"use client";

// Four questions, each with its reading and verdict, then who is slow. Plain boxes: no connector.
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { FRAMES, QUESTIONS, type Question } from "./scenes";

const box = "rounded-md border border-edge bg-plate p-2 font-mono text-mono-sm";
const label = "m-0! mb-1! text-muted-foreground";
const ORDER = Object.keys(QUESTIONS) as Question[];

export function MonitorStage() {
  const step = useStep();
  const frame = FRAMES[step ? step.index + 1 : 0];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <div className="flex justify-center">
        <Simulated />
      </div>
      <div className={box}>
        <p className={label}>The four questions</p>
        <ul className="m-0! flex list-none flex-col gap-1 p-0!">
          {ORDER.map((q) => {
            const [reading, verdict] = frame.rows[q];
            return (
              <li
                key={q}
                data-q={q}
                data-verdict={verdict}
                className={`m-0! grid min-h-[4.5rem] grid-cols-[1fr_auto] content-start items-start gap-x-2 gap-y-1 rounded-sm border px-2 py-1 motion-safe:transition-colors motion-safe:duration-500 ${verdict === "unknown" ? "border-edge text-muted-foreground opacity-30" : "border-ink text-ink"}`}
              >
                <span className="text-muted-foreground">{QUESTIONS[q]}</span>
                <span className={`rounded-sm border px-1 ${verdict === "warn" ? "border-accent" : "border-edge"}`}>{verdict}</span>
                <span className="col-span-2">{reading}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className={`${box} min-h-[8.5rem]`}>
        <p className={label}>Back pressured or busy, ms per second</p>
        <ul className="m-0! flex list-none flex-col gap-1 p-0!">
          {frame.busy.map((part) => (
            <li key={part} data-busy="" className={`m-0! rounded-sm border px-1 py-1 text-ink ${part.includes("busy") ? "border-accent" : "border-edge"}`}>
              {part}
            </li>
          ))}
          {frame.busy.length ? null : <li className="m-0! text-muted-foreground">not read yet</li>}
        </ul>
      </div>
      <dl className={`${box} m-0! grid grid-cols-[7.5rem_1fr] gap-x-2 gap-y-1 [&_dd]:m-0! [&_dt]:text-muted-foreground`}>
        <dt>First suspect</dt>
        <dd data-suspect="" className="text-ink">{frame.suspect}</dd>
      </dl>
    </div>
  );
}
