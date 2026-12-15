// The arithmetic of the payment fraud question (content/claims/g11.md, claims 3, 4, 5, 8, 11, 12, 14, 15, 17, 18, 20, 25 and 27).
// Nothing is run: every time, rate and size is an assumed input, stated here once.

const r1 = (n: number) => Math.round(n * 10) / 10;
export const sum = (...n: readonly number[]) => n.reduce((a, b) => a + b, 0);

/** The whole budget, from the API's receipt to its reply, in milliseconds. */
export const BUDGET_MS = 500;
/** The limit of each step in ms: receive, look up the shop's key, read both items, apply the rules, save, reply. */
export const LIMITS = { receive: 10, lookup: 15, read: 100, rules: 20, fallbackRules: 5, save: 60, reply: 10 } as const;
/** The steps' limits added up, for a rules step of `rules` ms. */
export const limitsTotal = (rules: number) => LIMITS.receive + LIMITS.lookup + LIMITS.read + rules + LIMITS.save + LIMITS.reply;
export const reserve = (budget: number, limits: number) => budget - limits;
/** One attempt of `attempt` ms plus one retry per wait: the worst case of an SDK that retries on its own. */
export const retryWorst = (attempt: number, waits: readonly number[]) => (waits.length + 1) * attempt + sum(...waits);

/** From a payment's commit to a feature a read can see, in ms: relay poll and producer wait, Kafka to the job, job buffers, processing, sink buffer and write. */
export const OUR_HOPS = [50, 5, 20, 20, 10, 50, 20] as const;
export const DEFAULT_HOPS = [50, 5, 20, 200, 10, 5_000, 20] as const;
export const freshness = (hops: readonly number[]) => sum(...hops);

/** Windows that hold one payment, and the updates a second at `rate` payments a second. */
export const windowUpdates = (rate: number, windows: readonly number[]) => rate * sum(...windows);

export const PEAK = 500;
export const PER_DAY = 8_640_000;
export const CARDS = 3_000_000;
export const SHOPS = 50_000;

export type StateInputs = {
  cards: number; cardKey: number; perDay: number; hours: number; sets: number; bucket: number; idBytes: number;
  shops: number; shopKey: number; shopBuckets: number; shopBucket: number;
};
export const STATE: StateInputs = { cards: CARDS, cardKey: 100, perDay: PER_DAY, hours: 25, sets: 3, bucket: 16, idBytes: 24, shops: SHOPS, shopKey: 100, shopBuckets: 60, shopBucket: 12 };
/** Payments of the window, at most one bucket in each set and one id for each. */
export const windowPayments = (s: StateInputs) => (s.perDay * s.hours) / 24;
export function stateBytes(s: StateInputs) {
  const cards = s.cards * s.cardKey;
  const buckets = s.sets * windowPayments(s) * s.bucket;
  const ids = windowPayments(s) * s.idBytes;
  const shops = s.shops * (s.shopKey + s.shopBuckets * s.shopBucket);
  return { cards, buckets, ids, shops, total: cards + buckets + ids + shops };
}
export const STATE_TOTAL = stateBytes(STATE).total;

/** A full checkpoint of `mb` megabytes at `rate` MB a second. */
export const checkpointSeconds = (mb: number, rate: number) => mb / rate;
/** The multiple of today's state at which a full checkpoint takes the whole interval. */
export const outlastsAt = (interval: number, rate: number, mb: number) => (interval * rate) / mb;

export type RestartInputs = {
  notice: number; start: number; load: number; interval: number; checkpoint: number; fresh: number; rate: number; catchUp: number;
  probeEvery: number; path: number; read: number; share: number; cap: number;
};
/**
 * The worst restart: the job dies just before a checkpoint completes, and scoring is degraded from the oldest probe passing `fresh`
 * until every probe is within `fresh` again and the API has read it. The newest probe the job has applied can be up to one probe
 * interval plus the path older than the job's place, so the job must get within `fresh - probeEvery - path` of now, and the API,
 * which reads the probes' times every `read` seconds and works out the age at each decision, sees it up to `read` later.
 */
export function restart(i: RestartInputs) {
  const done = r1(i.notice + i.start + i.load);
  const replayBack = r1(i.interval + i.checkpoint);
  const behind = r1(replayBack + done);
  const within = i.fresh - (i.probeEvery + i.path);
  const events = Math.round((behind - within) * i.rate);
  const catchSeconds = events / (i.catchUp - i.rate);
  const freshAt = done + catchSeconds + i.read;
  const staleAt = within;
  const degraded = r1(freshAt - staleAt);
  const payments = Math.round(i.rate * degraded);
  const approved = Math.round(payments * i.share);
  return { done, replayBack, behind, within, events, catchSeconds, freshAt, staleAt, degraded, payments, approved, held: payments - approved, money: approved * i.cap };
}
/** Payments decided by fallback in an outage of `seconds` at `rate`, the share at or under the cap, and the most money approved unscored. */
export function exposure(rate: number, seconds: number, share: number, cap: number) {
  const payments = rate * seconds;
  const approved = Math.round(payments * share);
  return { payments, approved, held: payments - approved, money: approved * cap };
}
/** Time to refill a backlog while payments keep arriving, and the payments decided by fallback meanwhile at the peak rate. */
export const rebuild = (backlog: number, catchUp: number, arrive: number) => ({ seconds: backlog / (catchUp - arrive), payments: Math.round((backlog / (catchUp - arrive)) * arrive) });

export type Score = { cardCount: number; declined: number; payments: number; amount: number };
/** Our rules: 5 or more card payments in 10 minutes 40; shop declines above half of its payments in the hour 30; an amount over 500.00 20. Under 50 approve, 50 to 79 review, 80 or more decline. `payments` is the shop's count before this one. */
export function scoreOf({ cardCount, declined, payments, amount }: Score) {
  const share = Math.round((declined / (payments + 1)) * 100);
  const points = (cardCount >= 5 ? 40 : 0) + (declined / (payments + 1) > 0.5 ? 30 : 0) + (amount > 500 ? 20 : 0);
  return { points, share, decision: points >= 80 ? "decline" : points >= 50 ? "review" : "approve" };
}
