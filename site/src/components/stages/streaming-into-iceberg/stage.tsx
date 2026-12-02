"use client";

// Rides arrive, files appear, and a new reader sees only what a commit named. Plain boxes: no connector.
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { FRAMES } from "./scenes";

const RIDES = ["r1", "r2", "r3", "r4", "r5", "r6"];
const box = "rounded-md border border-edge bg-plate p-2 font-mono text-mono-sm";
const label = "m-0! mb-1! text-muted-foreground";
const row = "m-0! flex list-none gap-1 p-0!";
const chip = "m-0! flex-1 rounded-sm border px-1 py-1 text-center motion-safe:transition-colors motion-safe:duration-500";

export function CommitStage() {
  const step = useStep();
  const frame = FRAMES[step ? step.index + 1 : 0];
  const files = Object.entries(frame.files);
  const seen = RIDES.slice(0, frame.reader);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <div className="flex justify-center">
        <Simulated />
      </div>
      <div className={box}>
        <p className={label}>Rides that have arrived</p>
        <ol className={row}>
          {RIDES.map((ride, i) => (
            <li key={ride} data-arrived={i < frame.arrived ? "" : undefined} className={`${chip} ${i < frame.arrived ? "border-ink text-ink" : "border-edge text-muted-foreground opacity-30"}`}>
              {ride}
            </li>
          ))}
        </ol>
        {/* Holds its line at every step, so Next does not move. */}
        <p aria-hidden={frame.arrived !== 6} className={`m-0! mt-1! text-muted-foreground ${frame.arrived === 6 ? "" : "invisible"}`}>r6 ended in an earlier hour</p>
      </div>
      <div className={`${box} min-h-[10.75rem]`}>
        <p className={label}>Data files in storage</p>
        <ul className="m-0! flex list-none flex-col gap-1 p-0!">
          {files.map(([name, state]) => (
            <li key={name} data-file="" className={`m-0! rounded-sm border px-2 py-0.5 motion-safe:transition-colors motion-safe:duration-500 ${state === "committed" ? "border-accent text-ink" : "border-edge text-muted-foreground"}`}>
              {name} {state}
            </li>
          ))}
          {files.length ? null : <li className="m-0! text-muted-foreground">no files yet</li>}
        </ul>
      </div>
      <dl className={`${box} m-0! grid grid-cols-[7.5rem_1fr] gap-x-2 gap-y-1 [&_dd]:m-0! [&_dt]:text-muted-foreground`}>
        <dt>A new reader sees</dt>
        <dd data-reader="" className="text-ink">{seen.join(" ") || "empty"}</dd>
        <dt>Latest commit</dt>
        <dd data-snapshot="" className="text-ink">{frame.snapshot}</dd>
      </dl>
    </div>
  );
}
