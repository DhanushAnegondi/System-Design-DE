// The arithmetic of content/claims/c5.md: one crash after a checkpoint, and the two estimates (claims 15, 28, 29).

export type Checkpoint = { count: number; offset: number };

/** One station's rides after `saved`, all handled, then a crash before the next checkpoint completes. */
export function recover(saved: Checkpoint, handled: number) {
  // rows: what an append sink ends up holding for these rides, once before the crash and once on replay.
  return { restored: saved.count, offset: saved.offset, after: saved.count + handled, rows: handled * 2 };
}

/** Longest checkpoint, plus longest restart, plus one interval, all in minutes. */
export const transactionMinutes = (checkpoint: number, restart: number, interval: number) => checkpoint + restart + interval;

export function sizing() {
  const [arrive, process, interval, take, down] = [2000, 5000, 60, 10, 120];
  const redone = arrive * (interval + take);
  const arrived = arrive * down;
  const backlog = redone + arrived;
  const megabytes = (5_000_000 * 100) / 1e6;
  const rate = Math.round((megabytes / interval) * 10) / 10;
  return {
    redone,
    arrived,
    backlog,
    seconds: Math.round(backlog / (process - arrive)),
    visible: interval + take,
    megabytes,
    rate,
    tenGigabytes: (megabytes * 10) / 1000,
    tenRate: Math.round((megabytes * 10) / interval),
  };
}
