// The arithmetic of content/claims/c7.md (claims 19-21 and the practice set).

const MINUTES_A_DAY = 1440;
const TARGET_BYTES = 536_870_912;

/** Megabytes (10^6 bytes) that arrive in one commit interval. */
export const perCommit = (rate: number, bytes: number, minutes: number) => (rate * 60 * minutes * bytes) / 1e6;

/** One day, when every writer gets data in every interval and writes one file per commit. */
export function day(rate: number, bytes: number, writers: number, minutes: number) {
  const commits = MINUTES_A_DAY / minutes;
  return { commits, files: commits * writers, megabytes: perCommit(rate, bytes, minutes) / writers };
}

/** A day's volume, and the fewest files it could fill at the target size. */
export function minimumFiles(rate: number, bytes: number) {
  const total = rate * 86_400 * bytes;
  return { gigabytes: Math.round(total / 1e8) / 10, files: Math.ceil(total / TARGET_BYTES) };
}

export const snapshotsKept = (minutes: number, days = 5) => (MINUTES_A_DAY / minutes) * days;
