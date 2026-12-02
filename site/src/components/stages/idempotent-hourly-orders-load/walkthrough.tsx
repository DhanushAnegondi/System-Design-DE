"use client";

// The pipeline replay: the architecture diagram as the object, then the concept Lesson's phases and stage bar.
import { StageBar } from "@/components/page/lesson";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { usePlayerKeys } from "@/player/provider";
import type { ReactNode } from "react";

const STAGE = "pipeline-stage";

// The diagram is a server component that reads files, so the page renders it and passes it in.
export function Walkthrough({ diagram }: { diagram: ReactNode }) {
  const onKeyDown = usePlayerKeys();
  return (
    <section data-wide data-section="arch" aria-label="Pipeline walkthrough" onKeyDown={onKeyDown} className="mt-4 flex min-w-0 flex-col gap-3">
      <div id={STAGE} data-walkthrough-stage className="min-w-0">
        {diagram}
      </div>
      {/* The article's column, as the toggles above and the text below. The list's own status line is off. */}
      <div data-stage-phases className="mx-auto w-full max-w-2xl min-w-0 [&_[role=status]]:hidden">
        <PhaseList />
      </div>
      <StageBar playerId={STAGE} empty="Nothing has been loaded yet." className="mx-auto w-full max-w-2xl" />
    </section>
  );
}
