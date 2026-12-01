"use client";

// Order ord_1: what the source says, what the job brings, and what the new table holds. Rows keep their place;
// nothing moves at rest or under reduced motion.
import { StageBar } from "@/components/page/lesson";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { Simulated } from "@/components/proto/readouts/simulated";
import { PlayerProvider, usePlayerKeys, useStep } from "@/player/provider";
import { STATES, trace } from "./scenes";

const STAGE = "backfill-stage";

function Order() {
  const step = useStep();
  const now = STATES[step ? step.index + 1 : 0];
  const lines = [
    ["Source database says", now.source],
    ["The job brings", now.brings],
    ["New table holds", now.table],
    ["What happens", now.did],
  ];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[28rem] flex-col gap-3">
      <Simulated />
      <p className="font-mono text-mono-sm text-muted-foreground">order ord_1</p>
      {/* Lines, not boxes: a bordered pill reads as a button (SI-1). */}
      <dl data-state="" className="m-0 flex flex-col divide-y divide-divider border-y border-divider">
        {lines.map(([term, value], i) => (
          <div key={term} className={`px-3 py-2 motion-safe:transition-colors ${i === 2 && step ? "bg-(--accent-tint)" : ""}`}>
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="min-h-[2lh] font-mono text-mono-md">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Walk() {
  const onKeyDown = usePlayerKeys();
  return (
    <section aria-label="One order across the backfill walkthrough" onKeyDown={onKeyDown} className="mx-auto mt-3 flex w-full max-w-2xl min-w-0 flex-col gap-3">
      <div id={STAGE} data-walkthrough-stage className="min-w-0">
        <Order />
      </div>
      <div data-stage-phases className="min-w-0 [&_[role=status]]:hidden">
        <PhaseList />
      </div>
      <StageBar playerId={STAGE} empty="The new table is empty." />
    </section>
  );
}

export function OrderStage() {
  return (
    <PlayerProvider id="backfill" trace={trace}>
      <Walk />
    </PlayerProvider>
  );
}
