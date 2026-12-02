"use client";

// One day through two attempts and a restatement, one step at a time. Plain boxes: nothing is drawn as a connector,
// and nothing moves at rest or under reduced motion.
import { useEffect } from "react";
import { StageBar } from "@/components/page/lesson";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { Simulated } from "@/components/proto/readouts/simulated";
import { PlayerProvider, usePlayerKeys, useStep } from "@/player/provider";
import { BOXES, FRAMES, trace } from "./scenes";

const STAGE = "revenue-gate-stage";

function Day() {
  const step = useStep();
  const at = step ? step.index + 1 : 0;
  const frame = FRAMES[at];
  // A box that changed below the sticky bar is brought into view; jsdom has no scrollIntoView.
  useEffect(() => {
    if (at > 0) document.querySelector(`#${STAGE} [data-changed]`)?.scrollIntoView?.({ block: "nearest" });
  }, [at]);
  return (
    <div className="mx-auto grid w-full min-w-0 max-w-[28rem] grid-cols-1 gap-2 md:max-w-[46rem] md:grid-cols-2 md:items-start">
      <div className="md:col-span-2">
        <Simulated />
      </div>
      {BOXES.map(({ id, title }) => {
        // SA-5: the box whose values changed at this step carries the accent border.
        const tone = frame.focus.includes(id) ? "border-accent" : "border-edge";
        return (
          <dl key={id} data-box={id} data-changed={frame.focus.includes(id) || undefined} className={`m-0! grid scroll-mt-24 scroll-mb-52 grid-cols-[9rem_minmax(0,1fr)] gap-x-2 rounded-md border bg-plate p-2 font-mono text-mono-sm motion-safe:transition-colors motion-safe:duration-500 [&_dd]:m-0! ${tone}`}>
            <dt className="col-span-2 m-0! mb-1! text-muted-foreground">{title}</dt>
            {frame.rows[id].map(([name, value]) => (
              <div key={name} className="contents">
                <dt className="text-muted-foreground">{name}</dt>
                {/* Two lines kept for "failing", so the control row below does not move at steps 3 and 4. */}
                <dd className={name === "failing" ? "text-ink min-h-[2lh]" : "text-ink"}>{value}</dd>
              </div>
            ))}
          </dl>
        );
      })}
    </div>
  );
}

function Walk() {
  const onKeyDown = usePlayerKeys();
  return (
    <section aria-label="Revenue gate walkthrough" onKeyDown={onKeyDown} className="mx-auto mt-3 flex w-full max-w-4xl min-w-0 flex-col gap-3">
      <div id={STAGE} data-walkthrough-stage className="min-w-0">
        <Day />
      </div>
      <div data-stage-phases className="min-w-0 [&_[role=status]]:hidden">
        <PhaseList />
      </div>
      <StageBar playerId={STAGE} empty="The day has not closed yet." />
    </section>
  );
}

export function DayStage() {
  return (
    <PlayerProvider id="revenuegate" trace={trace}>
      <Walk />
    </PlayerProvider>
  );
}
