// The prototype's motion (gsap there, one animation frame loop here: `motion` cost about 30 KB gzip of first load): camera tweens and one clock per player step.
import { useCallback, useEffect, useRef, useState } from "react";
import { cubicBezier, ease, reducedMotion } from "@/lib/motion";

export { reducedMotion };

const curve = cubicBezier(...ease.hl);

/** Calls `frame` with the fraction of `ms` gone by on every animation frame, ending on 1. Returns stop. */
function run(ms: number, frame: (t: number) => void) {
  const start = performance.now();
  let id = requestAnimationFrame(function tick(now) {
    // A frame's timestamp can be a little before `start`.
    const t = Math.max(0, Math.min(1, (now - start) / ms));
    if (t < 1) id = requestAnimationFrame(tick);
    frame(t);
  });
  return () => cancelAnimationFrame(id);
}

/** Eased progress, 0 to 1, of a move that starts at `start` ms on the step clock and takes `ms`. */
export const progress = (clock: number, start: number, ms: number) => curve(Math.max(0, Math.min(1, (clock - start) / ms)));

/** Numbers that move to a new target on the signature curve. */
export function useTween<T extends Record<string, number>>(initial: T) {
  const [value, setValue] = useState(initial);
  const now = useRef(initial);
  const stop = useRef<(() => void) | null>(null);

  const set = useCallback((next: T) => {
    stop.current?.();
    now.current = next;
    setValue(next);
  }, []);

  const to = useCallback(
    (target: T, ms: number) => {
      if (reducedMotion()) return set(target);
      stop.current?.();
      const from = now.current;
      stop.current = run(ms, (t) => {
        const p = curve(t);
        now.current = Object.fromEntries(Object.keys(target).map((k) => [k, from[k] + (target[k] - from[k]) * p])) as T;
        setValue(now.current);
      });
    },
    [set],
  );

  useEffect(() => () => stop.current?.(), []);
  return { value, now, to, set };
}

/**
 * Milliseconds since the player moved one step forward; Infinity when the step is at rest (also after a jump,
 * a step back, or under reduced motion). Not useStepMotion: the player ends a move after moveDuration, which
 * is too short for a read pass that goes layer by layer.
 */
export function useStepClock(index: number, ms: number): number {
  const [moved, setMoved] = useState({ index, forward: false });
  // Each tick names its move: React can replay a queued frame update after a reset, which must not revive it.
  const [tick, setTick] = useState<{ of: object; at: number }>();
  if (moved.index !== index) setMoved({ index, forward: index === moved.index + 1 && !reducedMotion() });
  useEffect(() => {
    if (!moved.forward) return;
    return run(ms, (t) => setTick({ of: moved, at: t < 1 ? t * ms : Infinity }));
  }, [moved, ms]);

  if (!moved.forward) return Infinity;
  return tick?.of === moved ? tick.at : 0;
}
