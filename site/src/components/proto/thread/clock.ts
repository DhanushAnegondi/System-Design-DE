/** Gets the ms it has been running; returns true while it still moves. */
export type Mover = (elapsed: number) => boolean;

/** One frame loop for a stage. It runs only while something moves and it is not paused. */
export function createClock() {
  const movers = new Map<Mover, number>();
  let frame = 0;
  let last: number | null = null;
  let paused = false;
  let rate = 1;

  const stop = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    // The next frame then carries no time, so a stop never turns into a jump.
    last = null;
  };
  const run = () => {
    if (paused || !movers.size) stop();
    else if (!frame) frame = requestAnimationFrame(tick);
  };
  function tick(now: number) {
    frame = 0;
    // Capped: a background tab hands back one huge frame.
    const dt = last === null ? 0 : Math.min(48, now - last) * rate;
    last = now;
    for (const [mover, before] of [...movers]) {
      if (!movers.has(mover)) continue;
      movers.set(mover, before + dt);
      if (!mover(before + dt)) movers.delete(mover);
    }
    run();
  }

  return {
    /** Starts a mover at 0 and returns how to remove it. */
    add(mover: Mover) {
      movers.set(mover, 0);
      run();
      return () => {
        movers.delete(mover);
        run();
      };
    },
    /** 2 runs every mover twice as fast. */
    setRate(next: number) {
      rate = next;
    },
    setPaused(next: boolean) {
      paused = next;
      run();
    },
  };
}
export type StageClock = ReturnType<typeof createClock>;
