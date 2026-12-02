// The arithmetic of the ad click question (content/claims/g13.md, claims 3, 4, 6 to 9, 11, 13, 16, 18, 21 and the practice).
// Nothing is run: every figure follows from the assumptions stated here. Sizes are in decimal units (1 MB = 1,000,000 bytes).

export const IMPRESSIONS_DAY = 1_728_000_000;
export const CLICK_SHARE = 0.01;
export const PEAK_FACTOR = 3;
export const EVENT_BYTES = 200;
export const CONSUMER_RATE = 5_000;
export const REPLICAS = 3;
export const KEEP_DAYS = 7;
/** Our pick: a topic's partition count cannot be reduced. */
export const PARTITIONS = 32;
export const DAY_SECONDS = 86_400;

export const clicksDay = (impressions: number, share: number) => Math.round(impressions * share);
export const eventsDay = (impressions: number, share: number) => impressions + clicksDay(impressions, share);
export const averageRate = (impressions: number, share: number) => eventsDay(impressions, share) / DAY_SECONDS;
export const peakRate = (average: number, factor: number) => average * factor;
/** Consumers, and so partitions, to keep up with a rate. */
export const keepUp = (rate: number, perConsumer: number) => Math.ceil(rate / perConsumer);
export const backlog = (rate: number, outageSeconds: number) => rate * outageSeconds;
/** Clearing a backlog in `hours` needs a spare rate on top of the arrivals, so capacity is the arrivals plus the spare. */
export const catchUpCapacity = (rate: number, outageSeconds: number, hours: number) => rate + backlog(rate, outageSeconds) / (hours * 3_600);
export const catchUp = (rate: number, outageSeconds: number, hours: number, perConsumer: number) => Math.ceil(catchUpCapacity(rate, outageSeconds, hours) / perConsumer);
export const bytesDay = (events: number, bytes: number) => events * bytes;
export const keptBytes = (perDay: number, days: number, replicas: number) => perDay * days * replicas;

/** A viral ad: its share of the peak impressions and clicks, all keyed to one partition. */
export const hotRate = (share: number, peakImpressions: number, peakClicks: number) => share * peakImpressions + share * peakClicks;
export const lagGrowth = (rate: number, perConsumer: number) => rate - perConsumer;
export const split = (rate: number, parts: number) => rate / parts;

/** Window state: two counters of 8 bytes and 100 bytes of key and window make one ad-minute 116 bytes. */
export const AD_MINUTE_BYTES = 116;
/** One open window, then 5 minutes of lateness and the 10 second bound. */
export const WINDOWS_HELD = 7;
export const windowState = (ads: number) => ads * WINDOWS_HELD * AD_MINUTE_BYTES;
export const ID_BYTES = 50;
export const idState = (perSecond: number, seconds: number) => perSecond * seconds * ID_BYTES;
export const CLICK_TTL_SECONDS = 26 * 3_600;
export const IMPRESSION_TTL_SECONDS = 300;
export const mb = (bytes: number) => bytes / 1_000_000;
export const gb = (bytes: number) => bytes / 1_000_000_000;
export const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

export const CHECKPOINT_RATE_MB = 100;
export const CHECKPOINT_INTERVAL = 60;
export const checkpointSeconds = (stateMb: number) => stateMb / CHECKPOINT_RATE_MB;
/** How many times today's state one interval can write. */
export const headroom = (stateMb: number) => (CHECKPOINT_INTERVAL * CHECKPOINT_RATE_MB) / stateMb;

/** Writes a second to the dashboard store: each active ad-minute is written every `every` seconds. */
export const storeWrites = (activeAds: number, every: number) => activeAds / every;
export const storeItems = (ads: number, minutes: number) => ads * minutes;

export const adMinutesDay = (ads: number) => ads * 1_440;
export const ITEM_BYTES = 100;
export const ROW_BYTES = 40;
export const COMPRESSION = 5;
export const RAW_KEEP_DAYS = 400;

export const COLLECTORS = 20;
/** Receive minutes checked for a billing day: from 5 minutes before it begins to the cutoff, 2 days 2 hours later. */
export const receiveMinutes = 50 * 60 + 5;
export const comparisons = (collectors: number, minutes: number) => collectors * minutes;
export const DEDUPE_ID_BYTES = 16;

export const PRICE_CLICK = 0.4;
export const PRICE_THOUSAND = 2;
export const impressionAmount = (impressions: number) => (impressions / 1_000) * PRICE_THOUSAND;
export const clickAmount = (clicks: number) => clicks * PRICE_CLICK;
export const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Live against final for one ad-day: late impressions dropped live, repeats counted live beyond the 5 minute window. */
export const liveTotal = (final: number, late: number, repeated: number) => final - late + repeated;
export const gapPercent = (final: number, live: number) => round(((live - final) / final) * 100, 2);

export const SCALE = 10;
