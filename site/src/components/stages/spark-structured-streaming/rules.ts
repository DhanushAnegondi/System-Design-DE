// content/claims/c3.md: the sink rule and the sizing. Arithmetic from stated assumptions, nothing measured.

/** What each sink holds after these write attempts, one list of event ids per attempt. */
export function sink(attempts: readonly (readonly string[])[]) {
  const written = attempts.flat();
  return { keyed: [...new Set(written)], appended: written.length };
}

/** Events that arrive in one trigger interval, or that pile up while the query is stopped. */
export const perTrigger = (perSecond: number, seconds: number) => perSecond * seconds;

/** Batches needed to clear a backlog; never, when the limit is not above what arrives meanwhile. */
export const batches = (backlog: number, limit: number, arriving: number) => (limit > arriving ? Math.ceil(backlog / (limit - arriving)) : Infinity);
