"use client";

// The first screen of a concept page: the heading, the object, then the player's controls and the current step.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { BoardView } from "@/components/boards/view";
import { StepControls } from "@/components/proto/controls/step-controls";
import { PhaseList } from "@/components/proto/readouts/phase-list";
import { PlayerProvider, usePlayerKeys, useStep } from "@/player/provider";
import { type Packed, unpack } from "@/lib/pack";
import type { Trace } from "@/player/types";

const STAGE = "commit-stage";

/** The words that belong to the topic: the section's name, and what is true before the first step. */
// `fit` sizes the walkthrough to its content, for a stage much shorter than the screen.
// `ms` is each step's movement time, where the stage sets its own.
// `room` holds a stage that grows between steps at its tallest, so the controls under it hold still (e2e/stage-bar).
export type Walk = { label: string; empty: string; fit?: boolean; ms?: Record<string, number>; room?: string };

/** The step controls with the sentence under them, stuck to the bottom of the screen (JA-1, SA-4, FI-2). */
export function StageBar({ playerId, empty, className = "" }: { playerId: string; empty: string; className?: string }) {
  const step = useStep();
  const said = useRef<HTMLDivElement>(null);
  // The bar hangs from the bottom of the screen, so a sentence that shrinks would drop the buttons: it only grows.
  // shortcut: the height is kept after a turn of the phone, reset it on resize if the spare room shows.
  useLayoutEffect(() => {
    if (said.current?.offsetHeight) said.current.style.minHeight = `${said.current.offsetHeight}px`;
  }, [step]);
  return (
    // Not stuck on a very short screen, where it would cover most of the page.
    <div data-stage-bar className={`z-10 flex flex-col gap-2 bg-ground py-2 [@media(min-height:32rem)]:sticky [@media(min-height:32rem)]:bottom-0 ${className}`}>
      <StepControls playerId={playerId} />
      {/* Room for the usual sentence, so the controls hold still from step to step. */}
      <div ref={said} aria-live="polite" aria-atomic="true" className="flex min-h-18 max-w-5xl flex-col gap-1 max-sm:min-h-24">
        <p data-step-title className="text-name">{step ? step.title : "Before the first step"}</p>
        <p className="text-body text-muted-foreground wrap-anywhere">
          {step ? step.caption : empty}
        </p>
      </div>
    </div>
  );
}

function Walkthrough({ walk, stage, children }: { walk: Walk; stage: ReactNode; children?: ReactNode }) {
  const onKeyDown = usePlayerKeys();
  return (
    // On a wide screen the section is the viewport under the anchor offset (globals.css), and the object takes what is left.
    <section
      aria-label={walk.label}
      onKeyDown={onKeyDown}
      className={`flex min-w-0 flex-col gap-3 max-sm:gap-2 ${children ? "px-4 py-4 max-sm:py-2 sm:px-6" : ""} ${walk.fit ? "" : "lg:h-[calc(100svh-6rem)] lg:min-h-[44rem]"}`}
    >
      {children}
      <div id={STAGE} data-section="walk" className="flex min-h-0 flex-1 flex-col">
        {stage && <div data-walkthrough-stage className={`flex flex-1 flex-col ${walk.room ?? "min-h-0"}`}>{stage}</div>}
      </div>
      {/* Above the bar, not in it: with the phases stuck too, a phone would lose a third of its screen. */}
      {/* The list's own status line is off: the sentence below is the one live region. */}
      <div data-stage-phases className="min-w-0 [&_[role=status]]:hidden">
        <PhaseList />
      </div>
      <StageBar playerId={STAGE} empty={walk.empty} />
    </section>
  );
}

type LessonProps = { trace: Trace | Packed<Trace>; walk: Walk; stage: ReactNode; boards?: ReactNode; children: ReactNode };

/**
 * `children` is the page heading, above the object; `stage` is the object the player drives, above the controls.
 * With `boards`, the page opens on them and the walkthrough is the second view.
 */
export function Lesson({ trace: sent, walk, stage, boards, children }: LessonProps) {
  const [trace] = useState(() => unpack(sent));
  return (
    <PlayerProvider id="cp" trace={trace} stepMs={walk.ms}>
      {boards ? (
        <section className="flex min-w-0 flex-col gap-3 px-4 py-4 max-sm:py-2 sm:px-6">
          {children}
          <BoardView staticView={boards} interactiveView={<Walkthrough walk={walk} stage={stage} />} />
        </section>
      ) : (
        <Walkthrough walk={walk} stage={stage}>{children}</Walkthrough>
      )}
    </PlayerProvider>
  );
}
