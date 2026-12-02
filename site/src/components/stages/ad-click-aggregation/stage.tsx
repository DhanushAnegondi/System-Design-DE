"use client";

// Ad a17 on 14 March in three plain boxes, with the bill taken from raw rows or from the stream. Nothing is drawn as a connector,
// and nothing moves at rest or under reduced motion. A box whose text changed at this step carries the accent border (SA-5).
import { useEffect, useRef, useState } from "react";
import { StageBar } from "@/components/page/lesson";
import { Segmented } from "@/components/proto/controls/segmented";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { Simulated } from "@/components/proto/readouts/simulated";
import { PlayerProvider, usePlayerKeys, useStep } from "@/player/provider";
import { BOXES, FRAMES, trace, VARIANTS, type Variant } from "./scenes";

const STAGE = "adclicks-stage";

function Day() {
  const step = useStep();
  const [variant, setVariant] = useState<Variant>("raw");
  const at = step ? step.index + 1 : 0;
  const { frame, focus } = FRAMES[variant][at];
  const root = useRef<HTMLUListElement>(null);
  // On a phone the step bar sticks over the lower boxes: bring the last changed one into view above it. jsdom has no scrollIntoView.
  useEffect(() => {
    if (at > 0) [...(root.current?.querySelectorAll("[data-changed]") ?? [])].at(-1)?.scrollIntoView?.({ block: "nearest" });
  }, [at]);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <div className="flex flex-col items-center gap-2">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="font-mono text-mono-sm text-muted-foreground">Bill from</span>
          <Segmented label="Bill from" variant="pills" value={variant} onChange={(value) => setVariant(value as Variant)} options={VARIANTS.map(({ value, label }) => ({ value, label }))} />
        </div>
        <Simulated />
      </div>
      <ul ref={root} className="m-0! flex list-none flex-col gap-2 p-0! font-mono text-mono-sm">
        {BOXES.map(({ id, title }) => {
          const changed = focus.includes(id);
          return (
            <li
              key={id}
              data-box={id}
              {...(changed ? { "data-changed": "" } : {})}
              className={`m-0! flex min-h-[5.5rem] sm:min-h-[4.5rem] scroll-mb-44 sm:scroll-mb-34! scroll-mt-24 lg:scroll-mt-0 flex-col rounded-md border bg-plate p-2 motion-safe:transition-colors motion-safe:duration-500 ${changed ? "border-accent" : "border-edge"}`}
            >
              <span className="text-muted-foreground">{title}</span>
              <span data-value={id} className="text-ink">{frame[id]}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Walk() {
  const onKeyDown = usePlayerKeys();
  return (
    <section aria-label="Ad click walkthrough" onKeyDown={onKeyDown} className="mx-auto mt-3 flex w-full max-w-4xl min-w-0 flex-col gap-3">
      <div id={STAGE} data-walkthrough-stage className="min-w-0">
        <Day />
      </div>
      <div data-stage-phases className="min-w-0 [&_[role=status]]:hidden">
        <PhaseList />
      </div>
      <StageBar playerId={STAGE} empty="No click has been counted yet, so the dashboard, the bill and the day are all still empty." />
    </section>
  );
}

export function DayStage() {
  return (
    <PlayerProvider id="adclicks" trace={trace}>
      <Walk />
    </PlayerProvider>
  );
}
