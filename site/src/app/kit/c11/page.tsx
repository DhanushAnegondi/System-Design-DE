"use client";

// Lab route for C11. ?state=iceberg|postgres shows one open card for the parity run.
import { useSyncExternalStore } from "react";
import { InspectCard, type InspectContent, type InspectMode, useInspectCard } from "@/components/proto/cards/inspect-card";
import entry from "@/lab/entries/c11";
import { LabFrame } from "@/lab/lab-frame";
import fixture from "../../../../tests/fixtures/lab/c11.json";

type Spec = InspectContent & { mode: InspectMode; trigger: string };
const specs = fixture as unknown as Record<string, Spec>;
const parityStates = ["iceberg", "postgres"];

// The page is a static export, so the query is only known in the browser.
const noSubscribe = () => () => {};
const readState = () => new URLSearchParams(window.location.search).get("state");

function Specimen({ spec, open }: { spec: Spec; open: boolean }) {
  const { mode, trigger, ...content } = spec;
  const { triggerProps, cardProps } = useInspectCard({ mode, defaultOpen: open });
  return (
    <>
      <button
        type="button"
        {...triggerProps}
        className="relative rounded-full border border-mid px-4 py-2 after:absolute after:inset-x-0 after:-inset-y-2 font-mono text-mono-sm focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-focus aria-expanded:border-edge"
      >
        {trigger}
      </button>
      <InspectCard {...cardProps} {...content} />
    </>
  );
}

export default function C11Page() {
  const query = useSyncExternalStore(noSubscribe, readState, () => null);
  const state = query && parityStates.includes(query) ? query : null;

  return (
    <LabFrame entry={entry} hint="Hover or focus an order to inspect it.">
      <div
        data-parity-state={state ?? undefined}
        // The cards open above their trigger, so the top padding keeps them off the hint.
        className={`flex flex-1 flex-wrap gap-4 ${state ? "items-center justify-center pt-48" : "content-start items-start justify-between pt-80"}`}
      >
        {Object.entries(specs)
          .filter(([name]) => !state || name === state)
          .map(([name, spec]) => (
            // Keyed by openness: after hydration the chosen specimen mounts again, open.
            <Specimen key={`${name}-${state === name}`} spec={spec} open={state === name} />
          ))}
      </div>
    </LabFrame>
  );
}
