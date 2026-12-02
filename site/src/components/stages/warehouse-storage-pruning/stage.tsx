"use client";

// The 6 boxes keep their places. A step sets the layout and the filter; the reader may try another filter on it.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { count } from "./rules";
import { blocksOf, DAY, type Filter, MOMENTS, readFor, RIDER, said } from "./scenes";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "none", label: "No filter" },
  { value: "day", label: "One day" },
  { value: "rider", label: "One rider" },
];

export function BlocksStage() {
  const step = useStep();
  const at = step ? step.index : -1;
  const moment = MOMENTS[at] ?? { layout: "day" as const, filter: "none" as const };
  // The reader's choice holds for the step it was made on.
  const [picked, setPicked] = useState<{ at: number; filter: Filter }>();
  const filter = picked?.at === at ? picked.filter : moment.filter;
  const asked = { none: "no filter yet", day: `ride_date = ${DAY} March`, rider: `rider_id = ${count(RIDER)}` }[filter];

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-lg flex-col items-center gap-3 max-sm:gap-2">
      <Simulated />
      <Segmented label="Filter" variant="pills" value={filter} onChange={(v) => setPicked({ at, filter: v as Filter })} options={FILTERS} />
      <p className="m-0! text-center font-mono text-mono-sm">
        <span className="block text-muted-foreground">{moment.layout === "day" ? "Table rides, loaded by day" : "Table rides, by date then rider"}</span>
        <span className="block">Filter: {asked}</span>
      </p>
      <ul className="m-0! grid w-full list-none! grid-cols-2 gap-2 pl-0!">
        {blocksOf(moment.layout).map((block, i) => {
          const read = filter === "none" ? undefined : readFor(block, filter) ? "scanned" : "pruned";
          // The range that rules a pruned one out stays readable: it is the reason.
          const dim = (line: Filter | "name") => `motion-safe:transition-opacity motion-safe:duration-500 ${read === "pruned" && line !== filter ? "opacity-28" : ""}`;
          return (
            <li key={i} data-block="" data-read={read} className={`rounded-md border p-2 font-mono text-mono-sm ${read === "scanned" ? "border-accent bg-(--accent-tint)" : "border-edge bg-plate"}`}>
              <p className={`m-0! font-semibold ${dim("name")}`}>Micro-partition {i + 1}</p>
              <p className={`m-0! ${dim("day")}`}>date {block.day} March</p>
              <p className={`m-0! ${dim("rider")}`}>riders {count(block.from)} to {count(block.to)}</p>
              {/* Outside the dimmed part, and in words: the state does not rest on colour. */}
              <p className={`m-0! mt-1! ${read === "scanned" ? "" : "text-muted-foreground"}`}>{read ?? "not asked"}</p>
            </li>
          );
        })}
      </ul>
      <p data-count="" className="m-0! font-mono text-mono-md">{said(moment.layout, filter)}</p>
    </div>
  );
}
