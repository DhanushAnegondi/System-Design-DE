// The two rules of content/claims/e2.md that decide a number: the pointer swap (claim 9) and the overlap estimate (claim 19).

/** A commit swaps the pointer from its base version to the next; it is refused when the base is no longer current. */
export function swap(current: number, base: number) {
  return base === current ? { ok: true, version: current + 1 } : { ok: false, version: current };
}

/**
 * The chance that at least one other commit window overlaps yours, for `writers` writers that each commit once a
 * period, with independent and uniform starts. Two windows overlap when their starts are within one window of each other.
 */
export function overlapChance(writers: number, windowSeconds = 2, periodSeconds = 60) {
  return 1 - (1 - (2 * windowSeconds) / periodSeconds) ** (writers - 1);
}
