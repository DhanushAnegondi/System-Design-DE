// Player state outside React, so a component re-renders only when the slice it selects changes (03 3.7).
import { initialCtx, transition } from "./machine";
import { initialState, scan } from "./reduce";
import type { PlayerCtx, PlayerEvent, SimState, Trace } from "./types";

export function createPlayerStore(trace: Trace) {
  const start = initialState(trace);
  const states = scan(trace);
  let ctx: PlayerCtx = initialCtx(trace.steps.length);
  const listeners = new Set<() => void>();

  return {
    trace,
    ctx: () => ctx,
    sim: (): SimState => (ctx.index < 0 ? start : states[ctx.index]),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    dispatch(event: PlayerEvent) {
      const next = transition(ctx, event);
      if (next === ctx) return;
      ctx = next;
      listeners.forEach((listener) => listener());
    },
  };
}

export type PlayerStore = ReturnType<typeof createPlayerStore>;
