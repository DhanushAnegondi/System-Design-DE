"use client";

// A client page: the player region needs the keyboard hook, so it exports no `metadata` title.
import { useEffect } from "react";
import { StepControls } from "@/components/proto/controls/step-controls";
import { PlayerProvider, usePlayer, usePlayerKeys, useStep, useTrace } from "@/player/provider";
import type { Trace } from "@/player/types";
import entry from "@/lab/entries/c3";
import { LabFrame } from "@/lab/lab-frame";
import fixture from "../../../../tests/fixtures/lab/c3.json";

const STAGE = "c3-stage";

function Demo() {
  const { status, index, total, play } = usePlayer();
  const { title } = useTrace();
  const step = useStep();
  const onKeyDown = usePlayerKeys();

  // Parity state: ?state=playing plays, and replays at the end so the shot always finds it playing.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("state") !== "playing") return;
    if (status === "idle" || status === "ended") play();
  }, [status, play]);

  return (
    <div role="region" aria-label={`${title} simulator`} data-parity-state={status} onKeyDown={onKeyDown} className="mt-8">
      <StepControls playerId={STAGE} />
      <p id={STAGE} aria-live="polite" aria-atomic="true" className="mt-6 max-w-xl font-mono text-mono-md text-muted-foreground">
        {/* The controls show the count; this copy is for the announcement. */}
        <span className="sr-only">
          step {index + 1} of {total}:{" "}
        </span>
        {step ? step.caption : "initial state"}
      </p>
    </div>
  );
}

export default function C3Page() {
  return (
    <LabFrame entry={entry} hint="Press play, or move one step at a time with back and next.">
      <PlayerProvider id="c3" trace={fixture as unknown as Trace}>
        <Demo />
      </PlayerProvider>
    </LabFrame>
  );
}
