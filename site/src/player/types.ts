// The trace shape is schema/trace.schema.json, generated into generated/trace.d.ts. Only player types live here.
export type { Check, Diff, FileChange, PointerMove, RowChange, State, Step, Trace } from "@/generated/trace";
import type { Diff, State } from "@/generated/trace";

/** 0..steps.length-1, produced only by clampStep(). */
export type StepIndex = number & { readonly __brand: "StepIndex" };

/** The primary move of a step (DS 6.1), derived from its diff. */
export type Move = "appear" | "swap" | "fill" | "unreference" | "vanish" | "check";

export interface SimState {
  state: State;
  lastDiff: Diff | null;
}

export type Speed = 1 | 2;
export type PlayerStatus = "idle" | "playing" | "paused" | "stepping" | "ended";

export interface PlayerCtx {
  status: PlayerStatus;
  /** -1 is the initial state, before step 0 is applied. */
  index: StepIndex | -1;
  total: number;
  speed: Speed;
  reducedMotion: boolean;
  resumeTo: "playing" | "paused";
}

export type PlayerEvent =
  | { type: "PLAY" | "PAUSE" | "NEXT" | "PREV" | "RESET" | "TICK" | "STEP_DONE" }
  | { type: "SEEK"; to: number }
  | { type: "SPEED"; to: Speed }
  | { type: "RM"; on: boolean };

export interface MotionCtrl {
  /** Aborted: jump to the end state now. */
  signal: AbortSignal;
  speed: Speed;
}
