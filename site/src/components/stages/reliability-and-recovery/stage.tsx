"use client";

// A stalled loader against the freshness budget: the table's age, the bad minutes, two burn rates and the alerts open.
// Plain boxes: no connector. A box whose value changed at this step carries the accent border (SA-5).
import { useEffect, useRef } from "react";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { SLO, budgetMinutes, periods } from "./rules";
import { FRAMES, type Frame } from "./scenes";

const box = "rounded-md border border-edge bg-plate p-2 font-mono text-mono-sm";
const label = "m-0! mb-1! text-muted-foreground";
const BUDGET = budgetMinutes(periods(SLO.windowDays), SLO.goalPercent);

type Box = { key: string; title: string; hint: string; value: (f: Frame) => string };
const BOXES: readonly Box[] = [
  { key: "bad", title: "Bad minutes in 30 days", hint: `budget ${BUDGET}`, value: (f) => (f.read ? `${f.read.bad} of ${BUDGET}` : "not counted") },
  { key: "burn1h", title: "Burn rate, last hour", hint: `page at ${SLO.pageBurn}`, value: (f) => (f.read ? f.read.burn1h.toFixed(1) : "not read") },
  { key: "burn3d", title: "Burn rate, last 3 days", hint: `ticket at ${SLO.ticketBurn}`, value: (f) => (f.read ? f.read.burn3d.toFixed(2) : "not read") },
  { key: "alerts", title: "Alerts open", hint: "", value: (f) => f.alerts },
];

export function BudgetStage() {
  const step = useStep();
  const at = step ? step.index + 1 : 0;
  const frame = FRAMES[at];
  const before = FRAMES[Math.max(0, at - 1)];
  const root = useRef<HTMLDivElement>(null);
  // On a phone the step bar sticks over the lower boxes: bring the changed one into view.
  useEffect(() => {
    if (at > 0) [...(root.current?.querySelectorAll("[data-changed]") ?? [])].at(-1)?.scrollIntoView?.({ block: "nearest" });
  }, [at]);
  return (
    <div ref={root} className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <div className="flex justify-center">
        <Simulated />
      </div>
      <dl className={`${box} m-0! grid grid-cols-[11rem_1fr] gap-x-2 [&_dd]:m-0! [&_dt]:text-muted-foreground`}>
        <dt>Since the last good publish</dt>
        <dd data-minutes="" className="text-ink">{frame.read ? `${frame.read.minutes} min` : "not started"}</dd>
      </dl>
      <div className={box}>
        <p className={label}>Table age limit {SLO.maxAgeMinutes} minutes, goal {SLO.goalPercent}%</p>
        <ul className="m-0! flex list-none flex-col gap-1 p-0!">
          {BOXES.map((b) => {
            const changed = at > 0 && b.value(frame) !== b.value(before);
            return (
              <li
                key={b.key}
                data-box={b.key}
                {...(changed ? { "data-changed": "" } : {})}
                className={`m-0! scroll-mb-44 scroll-mt-24 grid min-h-[3.25rem] grid-cols-[1fr_auto] content-start items-start gap-x-2 rounded-sm border px-2 py-1 motion-safe:transition-colors motion-safe:duration-500 ${changed ? "border-accent text-ink" : at === 0 ? "border-edge text-muted-foreground opacity-30" : "border-edge text-ink"}`}
              >
                <span className="text-muted-foreground">{b.title}</span>
                <span className="text-muted-foreground">{b.hint}</span>
                <span data-value={b.key} {...{ [`data-${b.key}`]: "" }} className="col-span-2">{b.value(frame)}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
