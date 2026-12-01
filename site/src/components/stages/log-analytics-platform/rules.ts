// The arithmetic of the log analytics question (content/claims/j1.md, claims 3 to 5, 7 to 9, 11, 12, 15, 19, 24 and the practice).
// Nothing is run: every figure follows from the assumptions stated here. Sizes are decimal (1 MB = 1,000,000 bytes, 1 GB = 1,000 MB).

export const DAY_BYTES = 2_000_000_000_000;
export const LINE_BYTES = 500;
export const PEAK_FACTOR = 3;
export const DAY_SECONDS = 86_400;
export const TASK_RATE = 10;
/** Our pick: a topic's partition count cannot be reduced. */
export const PARTITIONS = 24;
export const SERVICES = 400;
export const HOSTS = 600;
export const COMPRESSION = 5;
export const KEEP_DAYS = 90;
export const COMMITS_DAY = 1_440;
export const TARGET_BYTES = 536_870_912;

export const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;
export const linesDay = (bytes: number, lineBytes: number) => bytes / lineBytes;
export const perSecond = (perDay: number) => perDay / DAY_SECONDS;
/** MB a second from bytes a day. */
export const mbPerSecond = (bytes: number) => bytes / DAY_SECONDS / 1_000_000;
/** Tasks, and so partitions, to keep up with a rate in MB a second. */
export const keepUp = (rate: number, perTask: number) => Math.ceil(rate / perTask);
export const backlogMb = (rate: number, seconds: number) => rate * seconds;
/** Clearing a backlog in `clearSeconds` needs a spare on top of the arrivals, so capacity is the arrivals plus the spare. */
export const catchUpCapacity = (rate: number, outageSeconds: number, clearSeconds: number) => rate + backlogMb(rate, outageSeconds) / clearSeconds;
export const catchUp = (rate: number, outageSeconds: number, clearSeconds: number, perTask: number) => Math.ceil(catchUpCapacity(rate, outageSeconds, clearSeconds) / perTask);
export const spare = (partitions: number, perTask: number, rate: number) => partitions * perTask - rate;
/** Seconds to clear a backlog in MB at a spare in MB a second. */
export const clearSeconds = (backlog: number, spareRate: number) => backlog / spareRate;
export const keptTb = (tbPerDay: number, days: number, copies: number) => tbPerDay * days * copies;
export const compressedGb = (bytes: number, ratio: number) => bytes / ratio / 1_000_000_000;

/** A debug-logging storm: lag grows by the rate above one task's, in MB a second. */
export const lagGrowth = (rate: number, perTask: number) => rate - perTask;
export const split = (rate: number, parts: number) => rate / parts;
/** MB a second of the other services hashed to one partition, on average. */
export const othersPerPartition = (share: number, peak: number, partitions: number) => ((1 - share) * peak) / partitions;

export const filesDay = (perCommit: number) => perCommit * COMMITS_DAY;
export const averageFileBytes = (bytes: number, files: number) => bytes / files;
export const puts = (files: number, commits: number) => files + 3 * commits;
export const putCost = (count: number) => (count / 1_000) * 0.005;
/** Fewest files at a target size, and the most: each partition can end with one short file. */
export const fewestFiles = (bytes: number, target: number) => Math.ceil(bytes / target);
export const mostFiles = (bytes: number, target: number, partitions: number) => Math.floor(bytes / target + partitions);

/** MB of the columns read for a window: a share of the day's bytes for a share of its minutes. */
export const windowMb = (dayGb: number, serviceShare: number, minutes: number) => (dayGb * 1_000 * serviceShare * minutes) / COMMITS_DAY;
export const COLUMNS_READ = 0.86;
export const XSMALL_RATE = 200;
export const LARGE_RATE = 1_600;
export const seconds = (mb: number, rate: number) => mb / rate;
export const credits = (secondsRun: number, perHour: number) => (secondsRun / 3_600) * perHour;
export const PRICE_CREDIT = 3;
export const price = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const PRICE_STANDARD = 0.023;
export const PRICE_IA = 0.0125;
export const PRICE_RETRIEVAL = 0.01;
export const month = (gb: number, perGb: number) => gb * perGb;

/** Read minutes checked for a day: from 5 minutes before it begins to the cutoff, `hold` hours after it ends. */
export const closeMinutes = (hold: number) => 24 * 60 + hold * 60 + 5;
export const comparisons = (hosts: number, minutes: number) => hosts * minutes;
