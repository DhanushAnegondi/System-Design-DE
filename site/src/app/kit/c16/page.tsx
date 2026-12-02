"use client";

// Lab route for C16: the phase list on the real trace player, once per phase set. `load` is the one parity state.
import { useEffect } from "react";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { PlayerProvider, usePlayer } from "@/player/provider";
import type { Trace } from "@/player/types";
import entry from "@/lab/entries/c16";
import { LabFrame } from "@/lab/lab-frame";
import fixture from "../../../../tests/fixtures/lab/c16.json";

// Opening step per rail (c16.expect.md): together they show done, on, pending and a phase with no steps.
const rails = [
  { trace: fixture.concept as unknown as Trace, at: 5 },
  { trace: fixture.question as unknown as Trace, at: 11 },
];

function OpenAt({ step }: { step: number }) {
  const { seek } = usePlayer();
  useEffect(() => seek(step), [seek, step]);
  return null;
}

export default function C16Page() {
  return (
    <LabFrame entry={entry} hint="Click a phase to jump to its first step; a dimmed phase has no steps in that run.">
      <div data-parity-state="load" className="mt-8 flex flex-col gap-8">
        {rails.map(({ trace, at }) => (
          <section key={trace.id} aria-label={trace.id} className="flex min-w-0 flex-col gap-2">
            <h2 className="font-mono text-mono-sm text-muted-foreground">{trace.id}</h2>
            <PlayerProvider id={trace.id} trace={trace}>
              {/* Before the list: a #hash link, read by the provider afterwards, still wins. */}
              <OpenAt step={at} />
              <PhaseList />
            </PlayerProvider>
          </section>
        ))}
      </div>
    </LabFrame>
  );
}
