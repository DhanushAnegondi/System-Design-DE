// What the two 3D previews share: the state after a trace step, and the block's step clock kept inside one line.
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { duration } from "@/lib/motion";
import { applyDiff } from "@/player/reduce";
import type { Trace } from "@/player/types";

export const stateAfter = (trace: Trace, index: number) => trace.steps.slice(0, index + 1).reduce((state, step) => applyDiff(state, step.diff), trace.initial);

/** A move longer than a line (a read that goes version by version) is played faster, so it is never cut off. */
export function useLineClock(line: number, length: number) {
  const ms = Math.min(length, duration.view * 2 - duration.cardOut);
  return useStepClock(line, ms) * (length / ms);
}
