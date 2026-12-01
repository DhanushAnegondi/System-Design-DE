"use client";

// C3 step controls: `.ctrls` of the Orders Pipeline Simulator prototype, with back, next and reset (taste D-10).
import { PillButton } from "@/components/proto/controls/pill-button";
import { replays } from "@/player/machine";
import { usePlayer } from "@/player/provider";

// The prototype's 12x12 icons.
const PAUSE = "M4 2v8M8 2v8";
const PLAY = "M3.5 2.2v7.6l6-3.8z";

/** Needs a <PlayerProvider>. `playerId` is the DOM id of the stage these buttons drive. */
export function StepControls({ playerId, showSpeed = true }: { playerId: string; showSpeed?: boolean }) {
  const { status, index, total, speed, play, pause, next, prev, reset, setSpeed } = usePlayer();
  const playing = status === "playing";
  const stage = { "aria-controls": playerId };

  return (
    <div role="group" aria-label="Step controls" className="flex flex-wrap items-center gap-x-2 gap-y-4">
      <PillButton {...stage} onClick={reset}>
        reset
      </PillButton>
      <PillButton {...stage} onClick={prev} disabled={index < 0}>
        back
      </PillButton>
      {/* D-21: the label swaps; never aria-pressed or the accent fill. */}
      <PillButton {...stage} onClick={playing ? pause : play}>
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d={playing ? PAUSE : PLAY} />
        </svg>
        {playing ? "pause" : replays({ status, index, total }) ? "replay" : "play"}
      </PillButton>
      <PillButton {...stage} onClick={next} disabled={index >= total - 1}>
        next
      </PillButton>
      {showSpeed && (
        <PillButton {...stage} aria-label={`Speed ${speed}×`} onClick={() => setSpeed(speed === 1 ? 2 : 1)}>
          {speed}×
        </PillButton>
      )}
      <p aria-live="off" className="font-mono sm:ml-2 text-mono-md text-muted-foreground">
        step {index + 1} of {total}
      </p>
    </div>
  );
}
