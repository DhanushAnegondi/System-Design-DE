"use client";

// The sizing chain on one card: each step fills in one line. The only choice is the size of the app, and every
// figure recomputes. No connector is drawn: the lines are read top to bottom.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { useStep } from "@/player/provider";
import { lines } from "./scenes";

export function SizingStage() {
  const step = useStep();
  const [size, setSize] = useState("1");
  const done = step ? step.index + 1 : 0;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <Segmented label="Size of the app" variant="pills" value={size} onChange={setSize} options={[{ value: "1", label: "Today" }, { value: "10", label: "10 times" }]} />
      <p className="text-center font-mono text-mono-sm text-muted-foreground">Estimated, from the numbers on each line</p>
      <ol aria-label="The sizing chain" className="flex w-full list-none flex-col gap-1 p-0">
        {lines(Number(size)).map((line, i) => (
          <li
            key={line.id}
            data-line={line.id}
            data-current={done === i + 1 ? "" : undefined}
            className={`rounded-md border px-3 py-1 motion-safe:transition-colors motion-safe:duration-500 ${done === i + 1 ? "border-accent bg-(--accent-tint)" : "border-edge bg-plate"}`}
          >
            <p className="flex flex-wrap justify-between gap-x-3 font-mono text-mono-sm text-muted-foreground">
              <span className="text-ink">{line.title}</span>
              <span>{line.sum}</span>
            </p>
            {/* Two lines tall before it is filled, so the controls under the stage hold still. */}
            <p data-result="" className="flex min-h-10 items-center font-mono text-mono-sm text-ink">
              {done > i ? line.result : "?"}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
