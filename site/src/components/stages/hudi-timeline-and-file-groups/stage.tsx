"use client";

// The timeline above, one file group below, and what each query type answers. The reader's table type stays
// across steps, so the same step can be compared both ways.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { answers, STATES, type TableType } from "./scenes";

const TYPES: { value: TableType; label: string }[] = [
  { value: "cow", label: "Copy-on-write" },
  { value: "mor", label: "Merge-on-read" },
];

const label = "m-0! text-muted-foreground";

export function FileGroupStage() {
  const step = useStep();
  const [type, setType] = useState<TableType>("mor");
  const state = STATES[type][step ? step.index + 1 : 0];
  const said = answers(state);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-3 font-mono text-mono-sm">
      <Simulated />
      <Segmented label="Table type" variant="pills" value={type} onChange={(v) => setType(v as TableType)} options={TYPES} />
      <div className="w-full min-h-26">
        <p className={label}>timeline, all completed</p>
        <ol aria-label="Timeline" className="m-0! grid list-none! grid-cols-2 gap-x-3 pl-0!">
          {state.timeline.map((action, i) => (
            <li key={i} data-instant="">
              {i + 1} {action}
            </li>
          ))}
        </ol>
        {state.timeline.length === 0 && <p className="m-0!">nothing yet</p>}
      </div>
      <div className="w-full min-h-44 rounded-md border border-edge p-3">
        <p className={label}>file group fg1: rides r1, r2, r3</p>
        {state.slices.length === 0 && <p className="mt-2! mb-0!">no files yet</p>}
        {state.slices.map((files, i) => {
          const current = i === state.slices.length - 1;
          return (
            <div key={i} className="mt-2">
              {/* In words as well as dimmed: an older slice is still there until cleaning removes it. */}
              <p className={label}>
                slice {i + 1}, {current ? "current" : "older"}
              </p>
              <ul className="m-0! flex list-none! flex-wrap gap-2 pl-0!">
                {files.map((file) => (
                  <li key={file.name} data-file="" className={`rounded-md border px-2 py-1 motion-safe:transition-opacity motion-safe:duration-500 ${current ? "border-accent bg-(--accent-tint)" : "border-edge opacity-28"}`}>
                    {file.name}: r2 {file.r2}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <dl className="grid min-h-11 w-full grid-cols-[auto_minmax(0,1fr)] content-start gap-x-4 gap-y-1">
        <dt className={label}>snapshot query</dt>
        <dd>
          r2 = <span data-snapshot="">{said ? said.snapshot : "no rows"}</span>
        </dd>
        {type === "mor" && (
          <>
            <dt className={label}>read-optimized</dt>
            <dd className={said && said.optimized !== said.snapshot ? "text-accent" : undefined}>
              r2 = <span data-optimized="">{said ? said.optimized : "no rows"}</span>
            </dd>
          </>
        )}
      </dl>
    </div>
  );
}
