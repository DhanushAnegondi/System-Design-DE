"use client";

// The incident one step at a time. Plain boxes: nothing is drawn as a connector, and nothing moves at rest or under
// reduced motion.
import { useEffect } from "react";
import { StageBar } from "@/components/page/lesson";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { Simulated } from "@/components/proto/readouts/simulated";
import { PlayerProvider, usePlayerKeys, useStep } from "@/player/provider";
import { BOXES, FRAMES, trace } from "./scenes";

const STAGE = "bill-doubled-stage";

function Incident() {
  const step = useStep();
  const at = step ? step.index + 1 : 0;
  const frame = FRAMES[at];
  // A box that changed below the sticky bar is brought into view; jsdom has no scrollIntoView.
  useEffect(() => {
    // The last changed box, because the final step changes the first box and the proof box far below it.
    if (at > 0) [...document.querySelectorAll(`#${STAGE} [data-changed]`)].pop()?.scrollIntoView?.({ block: "nearest" });
  }, [at]);
  return (
    <div className="mx-auto grid w-full min-w-0 max-w-[28rem] grid-cols-1 gap-2 md:max-w-[58rem] md:grid-cols-2 md:items-start">
      <div className="md:col-span-2">
        <Simulated />
      </div>
      {BOXES.map(({ id, title }) => {
        // SA-5: the box whose values changed at this step carries the accent border.
        const tone = frame.focus.includes(id) ? "border-accent" : "border-edge";
        const idle = frame.rows[id].every(([, value]) => value === "-") ? "opacity-30" : "";
        // A fixed least height keeps the stage, and so the Next button, from jumping when a value first wraps.
        return (
          <dl key={id} data-box={id} data-changed={frame.focus.includes(id) || undefined} className={`m-0! grid min-h-[5.5rem] scroll-mt-24 lg:scroll-mt-0 scroll-mb-52 sm:scroll-mb-34! grid-cols-[10.5rem_minmax(0,1fr)] content-start gap-x-2 rounded-md border bg-plate p-2 font-mono text-mono-sm sm:min-h-[4.5rem] motion-safe:transition-colors motion-safe:duration-500 [&_dd]:m-0! ${tone} ${idle}`}>
            <dt className="col-span-2 m-0! mb-1! text-muted-foreground">{title}</dt>
            {frame.rows[id].map(([name, value]) => (
              <div key={name} className="contents">
                <dt className="text-muted-foreground">{name}</dt>
                <dd className="text-ink">{value}</dd>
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
    <section aria-label="Warehouse bill walkthrough" onKeyDown={onKeyDown} className="mx-auto mt-3 flex w-full max-w-4xl min-w-0 flex-col gap-3">
      <div id={STAGE} data-walkthrough-stage className="min-w-0">
        <Incident />
      </div>
      <div data-stage-phases className="min-w-0 [&_[role=status]]:hidden">
        <PhaseList />
      </div>
      <StageBar playerId={STAGE} empty="The incident has not started." />
    </section>
  );
}

export function BillStage() {
  return (
    <PlayerProvider id="billdoubled" trace={trace}>
      <Walk />
    </PlayerProvider>
  );
}
