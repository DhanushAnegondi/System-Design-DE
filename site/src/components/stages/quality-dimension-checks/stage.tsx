"use client";

// The five checks on one night's batch, then on an empty one. Plain boxes: no connector.
import { useStep } from "@/player/provider";
import { CHECKS, FRAMES } from "./scenes";

const box = "rounded-md border border-edge bg-plate p-2 font-mono text-mono-sm";
const label = "m-0! mb-1! text-muted-foreground";

export function CheckStage() {
  const step = useStep();
  const frame = FRAMES[step ? step.index + 1 : 0];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <dl className={`${box} m-0! grid grid-cols-[8.5rem_1fr] gap-x-2 gap-y-1 [&_dd]:m-0! [&_dt]:text-muted-foreground`}>
        <dt>Manifest lists</dt>
        <dd data-listed="" className="text-ink">{frame.listed ? `${frame.listed} rides` : "nothing yet"}</dd>
        <dt>Rows stored</dt>
        <dd data-stored="" className="text-ink">{frame.listed ? `${frame.stored} rows` : "nothing yet"}</dd>
      </dl>
      <div className={box}>
        <p className={label}>What each query counted, and the verdict</p>
        <ul className="m-0! flex list-none flex-col gap-1 p-0!">
          {CHECKS.map((name) => {
            const { count, verdict } = frame.rows[name];
            const tone = !count ? "border-edge text-muted-foreground opacity-30" : frame.focus.includes(name) ? "border-accent text-ink" : "border-edge text-ink";
            return (
              <li key={name} data-check={name} data-count={count} data-verdict={verdict} className={`m-0! grid grid-cols-[1fr_4.5rem_6.5rem] gap-2 rounded-sm border px-2 py-0.5 motion-safe:transition-colors motion-safe:duration-500 ${tone}`}>
                <span>{name}</span>
                <span className="text-right">{count || "-"}</span>
                <span>{verdict || "-"}</span>
              </li>
            );
          })}
        </ul>
        {/* Holds its lines at every step, so Next does not move. */}
        <p data-note="" className="m-0! mt-1! min-h-[2.75rem] text-muted-foreground">{frame.note || " "}</p>
      </div>
      <dl className={`${box} m-0! grid grid-cols-[8.5rem_1fr] gap-x-2 [&_dd]:m-0! [&_dt]:text-muted-foreground`}>
        <dt>The day is</dt>
        <dd data-day="" className="text-ink">{frame.day}</dd>
      </dl>
    </div>
  );
}
