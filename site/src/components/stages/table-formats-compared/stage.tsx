"use client";

// How far back the table still remembers, against how old the billing job's place is. The reader's setting stays
// across steps, so the same step can be compared both ways.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { AWAY, COMMIT_MINUTES, LONGEST } from "./scenes";

const label = "m-0! text-muted-foreground";

function Bar({ minutes, className }: { minutes: number; className: string }) {
  return (
    <div aria-hidden="true" className="h-3 w-full rounded-md bg-plate">
      <div className={`h-3 rounded-md motion-safe:transition-[width] motion-safe:duration-500 ${className}`} style={{ width: `${(minutes / LONGEST) * 100}%` }} />
    </div>
  );
}

export function ReaderStage() {
  const step = useStep();
  const [kept, setKept] = useState("10");
  const at = step ? step.index + 1 : 0;
  const reach = Number(kept) * COMMIT_MINUTES;
  const away = AWAY[at];
  const safe = away <= reach;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-3 font-mono text-mono-sm">
      <Simulated />
      <p className={label}>Hudi, one commit every {COMMIT_MINUTES} minutes. Commits kept:</p>
      <Segmented label="Commits kept" variant="pills" value={kept} onChange={setKept} options={[{ value: "10", label: "10" }, { value: "36", label: "36" }]} />
      <div className="flex w-full flex-col gap-4 rounded-md border border-edge p-3">
        <div className="flex flex-col gap-1">
          <p className="m-0!">
            <span className="text-muted-foreground">history kept </span>
            <span data-kept="">about {reach} min</span>
          </p>
          <Bar minutes={reach} className="bg-muted-foreground" />
        </div>
        <div className="flex flex-col gap-1">
          <p className="m-0!">
            <span className="text-muted-foreground">billing&apos;s place is </span>
            <span data-away="">{at ? `${away} min, ${away / COMMIT_MINUTES} commits` : "not set"}</span>
            {at ? <span className="text-muted-foreground"> old</span> : null}
          </p>
          <Bar minutes={away} className="bg-accent" />
        </div>
      </div>
      <p className="m-0!">
        <span className="text-muted-foreground">that place: </span>
        <span data-place="" className={at && !safe ? "text-accent" : undefined}>
          {!at ? "not read yet" : safe ? "inside the estimate" : "may be cleaned"}
        </span>
      </p>
      <p className={label}>Estimates only: check the place is really there.</p>
    </div>
  );
}
