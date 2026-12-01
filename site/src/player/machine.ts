// The statechart of docs/plan/03 section 3.4. Pure: effects (timers, motion) live in provider.tsx.
import { duration } from "../lib/motion";
import { clampStep, primaryMove } from "./reduce";
import type { Move, PlayerCtx, PlayerEvent, PlayerStatus, Speed, Step } from "./types";

export function initialCtx(total: number): PlayerCtx {
  return { status: "idle", index: -1, total, speed: 1, reducedMotion: false, resumeTo: "paused" };
}

/** On the last step and not playing, PLAY restarts from step 1: controls label it "replay". */
export function replays({ status, index, total }: Pick<PlayerCtx, "status" | "index" | "total">): boolean {
  return status !== "playing" && index === total - 1;
}

/** Unlisted (state, event) pairs and failed guards return ctx itself. */
export function transition(ctx: PlayerCtx, e: PlayerEvent): PlayerCtx {
  const { status, index, total, reducedMotion } = ctx;
  const hasNext = index < total - 1;
  const go = (to: PlayerStatus, n: number = index, resumeTo = ctx.resumeTo): PlayerCtx => ({
    ...ctx,
    status: to,
    index: n < 0 ? -1 : clampStep(n, total),
    resumeTo,
  });

  switch (e.type) {
    case "RESET":
      return go("idle", -1, "paused");
    case "SPEED":
      return { ...ctx, speed: e.to };
    case "RM":
      return { ...ctx, reducedMotion: e.on, status: e.on && status === "stepping" ? ctx.resumeTo : status };
    case "PLAY":
      if (status === "playing") return ctx;
      if (replays(ctx)) return go("playing", 0);
      if (status === "stepping") return go("playing", index, "playing");
      return hasNext ? go("playing", index + 1) : ctx;
    case "PAUSE":
      return status === "playing" ? go("paused") : ctx;
    case "TICK":
      if (status !== "playing") return ctx;
      return hasNext ? go("playing", index + 1) : go("ended");
    case "STEP_DONE":
      return status === "stepping" ? go(ctx.resumeTo) : ctx;
    case "NEXT":
      if (!hasNext || status === "ended") return ctx;
      if (status === "playing" || status === "stepping") return go(status, index + 1);
      return reducedMotion ? go("paused", index + 1) : go("stepping", index + 1, "paused");
    case "PREV":
      // idle is always at -1, so the guard covers it
      return index > -1 ? go("paused", index - 1) : ctx;
    case "SEEK":
      if (!Number.isFinite(e.to)) return ctx;
      return go("paused", clampStep(e.to, total));
    default: {
      const never: never = e;
      return never;
    }
  }
}

// DS 6.1 durations of each move.
export const moveDuration: Record<Move, number> = {
  appear: duration.enter + duration.paint,
  swap: duration.vanish,
  fill: duration.fast,
  unreference: duration.fade,
  vanish: duration.vanish,
  check: duration.paint,
};

const REST = 1200;
/** Reading time a character of caption: about 3 s for a typical 125 characters. */
const READ = 25;

/** How long `playing` stays on a step (DS 6.2 rule 4). `moveMs` replaces the move's time for a stage that sets its own. */
export function dwell(step: Step, speed: Speed, reducedMotion: boolean, moveMs = moveDuration[primaryMove(step)]): number {
  const read = Math.max(REST, step.caption.length * READ);
  return ((reducedMotion ? 0 : moveMs) + read) / speed;
}
