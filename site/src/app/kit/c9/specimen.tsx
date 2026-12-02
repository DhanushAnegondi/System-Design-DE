"use client";

// The lab specimen shared by the four C9 routes: the captured trace, the block, and the player's own controls.
// ?state=closed|open|3d|eye|flat|2d shows that state for the parity run.
import { useSyncExternalStore } from "react";
import { StepControls } from "@/components/proto/controls/step-controls";
import { IcebergBlock, type ViewId } from "@/components/proto/iceberg/iceberg-block";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { LabFrame } from "@/lab/lab-frame";
import type { LabEntry } from "@/lab/types";
import { PlayerProvider, usePlayerKeys, useStep } from "@/player/provider";
import type { Trace } from "@/player/types";
import fixture from "../../../../tests/fixtures/lab/c9.json";

const trace = fixture.trace as unknown as Trace;

// The parity map's state names and the view each one shows.
const parityViews: Record<string, ViewId> = { closed: "3d", open: "3d", "3d": "3d", eye: "eye", flat: "2d", "2d": "2d" };

// The page is a static export, so the query is only known in the browser.
const noSubscribe = () => () => {};
const readState = () => new URLSearchParams(window.location.search).get("state");

function Demo({ view }: { view: ViewId }) {
  const query = useSyncExternalStore(noSubscribe, readState, () => null);
  const state = query && query in parityViews ? query : null;
  const step = useStep();
  const onKeyDown = usePlayerKeys();
  return (
    <div role="region" aria-label={`${trace.title} simulator`} onKeyDown={onKeyDown} className="mt-6 flex flex-col gap-4">
      <StepControls playerId="c9-stage" />
      <PhaseList />
      <p id="c9-stage" aria-live="polite" aria-atomic="true" className="min-h-10 max-w-3xl font-mono text-mono-md text-muted-foreground">
        {step ? step.caption : "initial state: the table does not exist yet"}
      </p>
      {/* Keyed by state: after hydration the block mounts again in the asked state. */}
      <div key={state} data-parity-state={state ?? undefined} className="flex">
        <IcebergBlock views={fixture.views} defaultView={state ? parityViews[state] : view} defaultOpen={state === "open"} />
      </div>
    </div>
  );
}

export function Specimen({ entry, view = "3d" }: { entry: LabEntry; view?: ViewId }) {
  return (
    <LabFrame entry={entry} hint="Step through the captured run. Hover the block to open it, drag to turn it, point at a file to read it.">
      <PlayerProvider id="c9" trace={trace}>
        <Demo view={view} />
      </PlayerProvider>
    </LabFrame>
  );
}
