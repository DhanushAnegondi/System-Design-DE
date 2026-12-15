"use client";

import { useEffect, useRef } from "react";
import { StageBar } from "@/components/page/lesson";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { PlayerProvider, usePlayerKeys, useStep } from "@/player/provider";
import { boxes, frames, trace } from "./scenes";

const stageId = "event-dedup-stage";

function Walk() {
  const onKeyDown = usePlayerKeys();
  const step = useStep();
  const at = step ? step.index + 1 : 0;
  const root = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (at > 0) [...(root.current?.querySelectorAll("[data-changed]") ?? [])].at(-1)?.scrollIntoView?.({ block: "nearest" });
  }, [at]);

  return (
    <section aria-label="Deduplication walkthrough" onKeyDown={onKeyDown} className="mx-auto mt-3 flex w-full max-w-4xl min-w-0 flex-col gap-3">
      <div id={stageId} data-walkthrough-stage className="mx-auto w-full max-w-[36rem] min-w-0">
        <ul ref={root} className="m-0! grid list-none gap-2 p-0! font-mono text-mono-sm sm:grid-cols-2">
          {boxes.map(({ id, title }) => {
            const changed = at > 0 && frames[at][id] !== frames[at - 1][id];
            return (
              <li
                key={id}
                {...(changed ? { "data-changed": "" } : {})}
                className={`m-0! flex min-h-[5.5rem] scroll-mb-44 sm:scroll-mb-34! scroll-mt-24 lg:scroll-mt-0 flex-col rounded-md border bg-plate p-2 motion-safe:transition-colors motion-safe:duration-500 ${changed ? "border-accent" : "border-edge"}`}
              >
                <span className="text-muted-foreground">{title}</span>
                <span data-value={id} className="text-ink">{frames[at][id]}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div data-stage-phases className="min-w-0 [&_[role=status]]:hidden">
        <PhaseList />
      </div>
      <StageBar playerId={stageId} empty="Ready for the first retry." />
    </section>
  );
}

export function DedupStage() {
  return (
    <PlayerProvider id="eventdedup" trace={trace}>
      <Walk />
    </PlayerProvider>
  );
}
