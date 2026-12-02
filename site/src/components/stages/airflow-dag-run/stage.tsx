"use client";

// Two days on one timeline and one run. Every slot is fixed, so only the values change while stepping or switching.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { rideDay, runLabels, type Timetable } from "./rules";
import { MOMENTS, READY } from "./scenes";

const box = (live: boolean) => `rounded-md border p-2 motion-safe:transition-colors motion-safe:duration-500 ${live ? "border-accent bg-(--accent-tint)" : "border-edge bg-plate"}`;
const day = (n: number) => `${n} March`;
const RULE: Record<Timetable, string> = { trigger: "logical date minus one day", interval: "the date of data_interval_start" };

export function RunStage() {
  const [timetable, setTimetable] = useState<Timetable>("trigger");
  const step = useStep();
  const index = step ? step.index : -1;
  const m = MOMENTS[index] ?? READY;
  const run = runLabels(timetable, 9);
  const covered = m.labels && timetable === "interval";
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-lg flex-col items-center gap-3 font-mono text-mono-sm max-sm:gap-2">
      <Simulated />
      <Segmented
        label="Which timetable"
        variant="pills"
        value={timetable}
        onChange={(v) => setTimetable(v as Timetable)}
        options={[{ value: "trigger", label: "Trigger timetable" }, { value: "interval", label: "Data-interval timetable" }]}
      />
      <div className="grid w-full grid-cols-2 text-center">
        <div className={box(index === 0 || !!covered)}>
          <p className="m-0! font-semibold">8 March</p>
          <p className="m-0! text-muted-foreground">rides we report</p>
        </div>
        <div className={box(false)}>
          <p className="m-0! font-semibold">9 March</p>
          <p className="m-0! text-muted-foreground">the next day</p>
        </div>
      </div>
      <dl className="m-0! grid w-full grid-cols-[auto_1fr] gap-x-3 gap-y-1 [&_dd]:m-0! [&_dt]:text-muted-foreground">
        <dt>Run due</dt>
        <dd data-run="">{m.run ? `${day(run.runAt)} 00:00` : "none yet"}</dd>
        <dt>Data interval</dt>
        <dd data-interval="">{m.labels ? `${day(run.start)} 00:00 to ${day(run.end)} 00:00` : "none yet"}</dd>
        <dt>Logical date</dt>
        <dd data-logical="" className={m.labels ? "font-semibold" : ""}>{m.labels ? day(run.logical) : "none yet"}</dd>
        <dt>Ride day</dt>
        <dd data-ride="" className={m.ride ? "font-semibold" : ""}>{m.ride ? day(rideDay(timetable, run)) : "not worked out"}</dd>
        <dt>Rule used</dt>
        <dd data-rule="">{m.ride ? RULE[timetable] : "none yet"}</dd>
      </dl>
      <ol data-tasks="" aria-label="Tasks, each after the one before it" className="m-0! grid w-full list-none! grid-cols-4 gap-1 pl-0! text-center">
        {["extract", "load", "totals", "report"].map((task) => (
          <li key={task} className={`${box(!!m.done)} px-1!`}>
            <span className="block">{task}</span>{" "}
            <span className="block text-muted-foreground">{m.done ? "success" : "waiting"}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
