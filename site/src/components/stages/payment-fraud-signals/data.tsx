// The tables of the page. The wording is content/claims/g11.md; every figure is arithmetic from the assumed inputs in rules.ts.
// Nothing here is run.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { checkpointSeconds, PEAK, restart, STATE, STATE_TOTAL, stateBytes } from "./rules";

const count = (n: number) => n.toLocaleString("en-US");
const ms = (n: number) => `${count(n)} ms`;
const bytes = (n: number) => `${count(n)} B`;
const s = stateBytes(STATE);
const MB = STATE_TOTAL / 1_000_000;

export const Size = () => (
  <Rows
    caption="Estimated, assuming 3,000,000 cards, 50,000 shops, 8,640,000 payments a day, 100 bytes a key and 16 bytes a bucket"
    rows={[
      { part: "Card keys", "count and size": "3,000,000 at 100 B", bytes: bytes(s.cards) },
      { part: "Card buckets", "count and size": "27,000,000 at 16 B", bytes: bytes(s.buckets) },
      { part: "Payment ids of 25 hours", "count and size": "9,000,000 at 24 B", bytes: bytes(s.ids) },
      { part: "Shop keys with 60 buckets", "count and size": "50,000 at 820 B", bytes: bytes(s.shops) },
      { part: "Total", "count and size": "", bytes: bytes(STATE_TOTAL) },
    ]}
  />
);

export const Budget = () => (
  <Rows
    caption="Estimated, assuming a limit for each of the six steps, the first two shown as one row, and the fallback path"
    rows={[
      { step: "Receive, then look up the shop's key", limit: ms(25), "on fallback": ms(25) },
      { step: "Read the card item and the shop item", limit: ms(100), "on fallback": ms(100) },
      { step: "Apply the rules", limit: ms(20), "on fallback": ms(5) },
      { step: "Save payment, decision and outbox row", limit: ms(60), "on fallback": ms(60) },
      { step: "Send the reply", limit: ms(10), "on fallback": ms(10) },
    ]}
  />
);

export const Freshness = () => (
  <Rows
    caption="Estimated, assuming these times in milliseconds from commit to a readable feature: our settings against the defaults"
    rows={[
      { hop: "Relay poll and producer wait", "our settings": ms(55), "at defaults": ms(55) },
      { hop: "Kafka to the job", "our settings": ms(20), "at defaults": ms(20) },
      { hop: "Job output buffers, two exchanges", "our settings": ms(20), "at defaults": ms(200) },
      { hop: "Processing", "our settings": ms(10), "at defaults": ms(10) },
      { hop: "Sink buffer and write", "our settings": ms(70), "at defaults": ms(5_020) },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="Where the score is worked out, and what each choice does not give"
    rows={[
      { choice: "Score in the API from stored features", "right when": "the decision must come back in a fixed budget, whatever the stream is doing", "does not give": "a count that includes payments of the last 175 ms" },
      { choice: "Score inside the stream job", "right when": "the answer may come later than the shop waits", "does not give": "a reply inside 500 ms: an exactly-once sink shows output at a checkpoint" },
      { choice: "Count in the API with no job", "right when": "the burst inside the gap matters more than a possible over-count", "does not give": "a safe retry: a repeated counter update can count twice" },
    ]}
  />
);

export const Fallbacks = () => (
  <Rows
    caption="What to do when features are missing or old, and what each rule risks"
    rows={[
      { rule: "Approve up to 20.00, review the rest", "right when": "most payments are small and a person can read the rest", risk: "payments up to 20.00 are approved with no score" },
      { rule: "Approve everything", "right when": "a lost sale costs more than any fraud", risk: "every fraudulent payment passes while scoring is down" },
      { rule: "Decline everything", "right when": "a shop can retry later at no cost", risk: "every good shopper is refused while scoring is down" },
    ]}
  />
);

export const Stores = () => (
  <Rows
    caption="Which store serves the read, and what each does not give"
    rows={[
      { store: "DynamoDB feature store (ours)", "right when": "one point read by key must return inside our 100 ms deadline", "does not give": "a query across keys: the read names the key" },
      { store: "Snowflake interactive warehouse", "right when": "many repeated queries need low latency", "does not give": "a promise of 100 ms: its query limit is 5 seconds" },
      { store: "Lake table from a standard warehouse", "right when": "the answer may be as old as the lake commit", "does not give": "seconds of freshness: its metadata refreshes every 30 s by default" },
    ]}
  />
);

export const Tables = () => (
  <Rows
    caption="What each table holds, who writes it and its key"
    rows={[
      { table: "payments", "one row per": "payment, with decision, basis and features used", "written by": "the API", key: "shop and idempotency key" },
      { table: "outbox", "one row per": "event to publish, and one per probe", "written by": "the API, the probe sender", key: "outbox id" },
      { table: "feature store", "one row per": "card token or shop id", "written by": "the stream job", key: "card#token or shop#id" },
      { table: "second_looks", "one row per": "fallback approval scored again", "written by": "the review service", key: "payment id" },
      { table: "review_cases", "one row per": "score of 50 or more on a second look", "written by": "the review service", key: "payment id" },
    ]}
  />
);

export const Rules = () => (
  <Rows
    caption="The rules of our score, which are ours and not a model"
    rows={[
      { rule: "Card payments in the last 10 minutes, including this one, 5 or more", points: "40" },
      { rule: "Shop declines in the last hour above half its payments, counting this one", points: "30" },
      { rule: "Amount over 500.00", points: "20" },
      { rule: "Score under 50, from 50 to 79, 80 or more", points: "approve, review, decline" },
      { rule: "p7001: 4 + 1 = 5 payments, 22 / (30 + 1) = 71 percent, 49.00", points: "40 + 30 + 0 = 70, review" },
    ]}
  />
);

const worst = restart({ notice: 10, start: 30, load: 9.9, interval: 30, checkpoint: 9.9, fresh: 15, rate: PEAK, catchUp: 5_000, probeEvery: 5, path: 0.175, read: 1, share: 0.6, cap: 20 });

export const Restart = () => (
  <Rows
    caption="Estimated, assuming a worst restart at the peak: the job dies just before a checkpoint completes"
    rows={[
      { step: "Restart finished", working: "10 + 30 + 9.9", result: `${worst.done} s` },
      { step: "Behind in event time", working: "(30 + 9.9) + 49.9", result: `${worst.behind} s` },
      { step: "Catch up to within 15 - 5.175 = 9.8 s", working: "(89.8 - 9.8) x 500 / 4,500", result: `${(Math.round(worst.catchSeconds * 10) / 10).toFixed(1)} s` },
      { step: "Every probe fresh, read by the API", working: "49.9 + 8.9 + 1", result: `${(Math.round(worst.freshAt * 10) / 10).toFixed(1)} s` },
      { step: "Degraded, from 9.8 s", working: "59.8 - 9.8", result: `about ${Math.round(worst.degraded)} s` },
    ]}
  />
);

export const Scale = () => (
  <Rows
    caption="Estimated, with the same assumptions at 10 and 100 times the cards and payments"
    rows={[
      { quantity: "Cards", now: count(3_000_000), "10 times": count(30_000_000), "100 times": count(300_000_000) },
      { quantity: "State", now: `${count(Math.round(MB))} MB`, "10 times": `${(MB / 100).toFixed(2)} GB`, "100 times": `${(MB / 10).toFixed(1)} GB` },
      { quantity: "Full checkpoint, interval 30 s", now: `${checkpointSeconds(MB, 100).toFixed(2)} s`, "10 times": `${checkpointSeconds(MB * 10, 100).toFixed(1)} s`, "100 times": `${count(Math.round(checkpointSeconds(MB * 100, 100)))} s` },
      { quantity: "Write units a second at the peak", now: count(PEAK * 2), "10 times": count(PEAK * 20), "100 times": count(PEAK * 200) },
      { quantity: "State reload after a restart", now: `${checkpointSeconds(MB, 100).toFixed(1)} s`, "10 times": `${checkpointSeconds(MB * 10, 100).toFixed(1)} s`, "100 times": `${count(Math.round(checkpointSeconds(MB * 100, 100)))} s, ${(checkpointSeconds(MB * 100, 100) / 60).toFixed(1)} minutes` },
    ]}
  />
);

const BROKEN = [
  ["The store is slow or down", "the fallback share rises, with basis fallback_timeout or fallback_error", "the store recovers, and the second look scores the approvals. The alert fires at 1 percent"],
  ["The job restarts", "the oldest probe age passes 15 s, and the basis is fallback_stale for about 50 s at the peak", "none to do. The second look runs after recovery"],
  ["The defaults are left on: a 100 ms flush interval and a 5000 ms sink buffer", "the oldest probe age at rest swings about 5.3 to 11.3 s instead of 0.2 to 6.2 s", "set the flush interval to 10 ms and the sink buffer to 50 ms"],
  ["The SDK retries inside the budget", "the decision latency 99th percentile sits near 500 ms, with timeouts", "make one attempt and let our own 100 ms deadline decide"],
  ["A burst of one card inside the gap", "review shows many payments of one card inside 175 ms, each with a low count", "a ceiling for one payment, or count in the API if the product accepts a possible over-count"],
  ["One shop's item throttles", "WriteKeyRangeThroughputThrottleEvents rises while the table is far below its limits", "write that item at most once a second"],
  ["The relay stops", "the probes use the same outbox, so the oldest probe age passes 15 s although the job is healthy, and outbox rows pile up", "restart the relay. The job drops repeats from the last hour, and after an outage longer than 1 hour a repeated row can be counted twice in the card's counts. The second look scores the fallbacks"],
  ["The watermark stops", "state size grows, the timers do not fire and the watermark's lag rises, while scoring is unaffected", "mark idle inputs in the watermark strategy, and find the stalled input"],
  ["A release changes the state layout", "the restore fails, or the counts differ from a recount of the same payments", "restore the old job from the savepoint, keep a stable uid on every operator, and rebuild only as for lost state"],
] as const;

export const Faults = () => (
  <>
    {BROKEN.map(([what, notice, repair]) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}.</p>
        <p>Repair: {repair}.</p>
      </Reveal>
    ))}
  </>
);
