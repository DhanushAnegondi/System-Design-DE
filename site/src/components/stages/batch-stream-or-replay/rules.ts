// The rules of content/claims/f1.md that decide a number or a day: the retention and replay arithmetic (claims 15 and
// 16, practice 1 and 2), the boundary day of the Lambda serving view (claim 18, practice 4), the version guard on a
// late fare correction (publish protocol) and where a new reader starts (claim 12, practice 3).

const SECONDS_A_DAY = 86_400;

/** Events in `days` days at `perDay` events a day. */
export const eventsIn = (days: number, perDay: number) => days * perDay;

/** Gigabytes (decimal) for `events` messages of `bytes` bytes each, kept in `copies` copies. */
export const gigabytes = (events: number, bytes: number, copies: number) => (events * bytes * copies) / 1e9;

/** Events a second that a replay gains on the live stream: its speed less the arrivals, rounded as the sheet does. */
export const netRate = (processedPerSecond: number, arrivedPerDay: number) => processedPerSecond - Math.round(arrivedPerDay / SECONDS_A_DAY);

/** Seconds to work off `backlog` events when the job reads `processedPerSecond` and `arrivedPerDay` keep arriving. */
export const catchUpSeconds = (backlog: number, processedPerSecond: number, arrivedPerDay: number) => Math.ceil(backlog / netRate(processedPerSecond, arrivedPerDay));

/** The same, when the arrival rate is given in events a second. */
export const catchUpSecondsAt = (backlog: number, processedPerSecond: number, arrivedPerSecond: number) => Math.ceil(backlog / (processedPerSecond - arrivedPerSecond));

/** Events still behind after `seconds` of replay. */
export const behindAfter = (backlog: number, processedPerSecond: number, arrivedPerDay: number, seconds: number) => Math.max(0, backlog - netRate(processedPerSecond, arrivedPerDay) * seconds);

export const hours = (seconds: number) => seconds / 3600;

/** Days of the topic's retention left for the oldest record the replay needs, when that record is `neededAgeDays` old. */
export const daysLeft = (keptDays: number, neededAgeDays: number) => keptDays - neededAgeDays;

/** A replay is safe from retention when the oldest needed record outlives the replay. */
export const outlivesReplay = (keptDays: number, neededAgeDays: number, replaySeconds: number) => daysLeft(keptDays, neededAgeDays) * SECONDS_A_DAY > replaySeconds;

/** The most days a replay can rebuild from a log that keeps `keptDays`, for a defect live `liveDays`. */
export const replayableDays = (keptDays: number, liveDays: number) => Math.min(keptDays, liveDays);

/** What a compacted topic can rebuild: the latest value per key, but not a total over every change. */
export const rebuildableFromCompacted = (need: "latest per key" | "every change") => need === "latest per key";

/** The days the dashboard adds: batch for days up to the boundary day, speed only for days after it. */
export function serving(boundary: number, batchDays: readonly number[], speedDays: readonly number[]) {
  return { batch: batchDays.filter((d) => d <= boundary), speed: speedDays.filter((d) => d > boundary) };
}

/** A version applies a fare correction only when its fare version is higher than the one it holds. */
export const applies = (held: number | undefined, version: number) => version > (held ?? 0);

/** Where a new reader starts when nothing says otherwise (claim 12). */
export const DEFAULT_START = { "Kafka consumer": "latest", "Spark streaming query": "latest", "Flink Kafka source": "earliest" } as const;

/** A new job replays something from the log only if its start is the earliest offset. */
export const replaysAnything = (engine: keyof typeof DEFAULT_START) => DEFAULT_START[engine] === "earliest";
