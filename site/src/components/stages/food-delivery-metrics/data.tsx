// The tables of the page. The wording is content/claims/g9.md; the sizes are arithmetic from the assumed inputs in rules.ts.
// Nothing here is run.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import {
  CANCEL_RATE, COURIERS, DEDUP_HOURS, KEY_BYTES, ORDERS, PEAK_HOURS, PEAK_SHARE, WINDOW_MINUTES,
  cancelled, dailyCount, dedupKeys, delivered, eventsADay, liveCount, megabytes, orderEvents, peakEventsPerSecond, windowsADay, type Causes as CauseCounts,
} from "./rules";

const count = (n: number) => n.toLocaleString("en-US");
const signed = (n: number) => (n > 0 ? `+${count(n)}` : count(n));
const size = (mb: number) => (mb >= 1000 ? `${Math.round(mb / 10) / 100} GB` : `${Math.round(mb)} MB`);

const DELIVERED = delivered(ORDERS, CANCEL_RATE);
const CANCELLED = cancelled(ORDERS, CANCEL_RATE);
const ORDER_EVENTS = orderEvents(DELIVERED, CANCELLED);
const EVENTS = eventsADay(ORDER_EVENTS, COURIERS);
const PEAK_RATE = peakEventsPerSecond(ORDER_EVENTS, PEAK_SHARE, PEAK_HOURS);
const KEYS = dedupKeys(PEAK_RATE, DEDUP_HOURS);
/** The day of the example: delivered truth and the causes of the gap between the two paths. */
export const DAY: CauseCounts = { late: 300, repeated: 72, corrected: 230 };

export const Size = () => (
  <Rows
    caption="Estimated, assuming 120,000 orders a day, 4 percent cancelled, 60 percent of orders in three peak hours, 15,000 couriers and 200 bytes a dedup key"
    rows={[
      { quantity: "Delivered orders a day", value: `${count(DELIVERED)} of ${count(ORDERS)}` },
      { quantity: "Events a day", value: `${count(EVENTS)}, about ${Math.round(EVENTS / 86_400)} a second` },
      { quantity: "Order events a second in the peak hours", value: String(PEAK_RATE) },
      { quantity: "Dedup state for 2 hours at the peak", value: `about ${count(Math.round(KEYS / 1000) * 1000)} keys, ${Math.round(megabytes(KEYS, KEY_BYTES))} MB` },
      { quantity: "Windows a day", value: `${windowsADay(WINDOW_MINUTES)} (276 or 300 when the clocks change)` },
    ]}
  />
);

export const Scale = () => (
  <Rows
    caption="Estimated, with the same assumptions at 10 and 100 times the orders"
    rows={[
      { quantity: "Events a day", now: count(EVENTS), "10 times": count(EVENTS * 10), "100 times": count(EVENTS * 100) },
      { quantity: "Order events a second at the peak", now: String(PEAK_RATE), "10 times": count(Math.round(PEAK_RATE * 10)), "100 times": count(Math.round(PEAK_RATE * 100)) },
      { quantity: "Dedup keys held for 2 hours", now: count(KEYS), "10 times": count(dedupKeys(PEAK_RATE * 10, DEDUP_HOURS)), "100 times": count(dedupKeys(PEAK_RATE * 100, DEDUP_HOURS)) },
      { quantity: "State for those keys", now: size(megabytes(KEYS, KEY_BYTES)), "10 times": size(megabytes(KEYS * 10, KEY_BYTES)), "100 times": size(megabytes(KEYS * 100, KEY_BYTES)) },
      { quantity: "Windows a day", now: String(windowsADay(WINDOW_MINUTES)), "10 times": String(windowsADay(WINDOW_MINUTES)), "100 times": String(windowsADay(WINDOW_MINUTES)) },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="How many paths"
    rows={[
      { choice: "One dynamic table over the replicated rows", "right when": "operations can wait the feed's lag plus the target lag: about 6 minutes", "does not give": "figures within a minute, or events for other consumers" },
      { choice: "Two paths: a stream job and a daily build (ours)", "right when": "a figure is needed in seconds and the daily numbers must be exact", "does not give": "one implementation: they need shared definitions and a reconciliation" },
      { choice: "One streaming path with replay", "right when": "the log keeps all the history you will replay", "does not give": "corrections made outside the log, such as a support change" },
    ]}
  />
);

export const MoreChoices = () => (
  <Rows
    caption="Where the live path starts, and how delivery time is shown"
    rows={[
      { choice: "Live source: outbox events (ours)", "right when": "the event is written with the data, in order", "does not give": "corrections that send no event" },
      { choice: "Live source: the change feed", "right when": "a figure within minutes is enough", "does not give": "seconds" },
      { choice: "Delivery time: parts live, exact daily (ours)", "right when": "the live view needs a mean or a share", "does not give": "an exact live median" },
      { choice: "Delivery time: approximate states", "right when": "one rollup across partitions is needed", "does not give": "an exact value" },
    ]}
  />
);

export const Definitions = () => (
  <Rows
    caption="The definitions both paths use"
    rows={[
      { metric: "Orders placed", rule: "distinct order ids whose placed time falls in the window", "counted in": "the window of placed" },
      { metric: "Orders delivered", rule: "distinct ids whose delivered time falls in it; cancelled never", "counted in": "the window of delivered" },
      { metric: "Delivery minutes", rule: "placed to delivered, by event time", "counted in": "the window of delivered" },
      { metric: "Busy minutes", rule: "minutes with one order or more in hand; two orders count once", "counted in": "cut at the window edge" },
      { metric: "On-shift minutes", rule: "shift_start to shift_end; the daily path closes an open shift", "counted in": "cut at the window edge" },
    ]}
  />
);

export const Causes = () => (
  <Rows
    caption="The four causes of a difference, and where each is counted"
    rows={[
      { cause: "Late events", "live path": "lower: it drops them", "daily path": "counts them", "counted from": "the quarantine topic" },
      { cause: "Repeats the state did not hold", "live path": "higher: counted again", "daily path": "counts each once", "counted from": "the job's log of counted ids" },
      { cause: "Corrections after delivery", "live path": "never hears of them", "daily path": "lower", "counted from": "later history rows" },
      { cause: "Open shifts", "live path": "counts to the day's end", "daily path": "closes at the last event plus 30 minutes", "counted from": "the shifts closed" },
    ]}
  />
);

export const DayExample = () => (
  <Rows
    caption="Estimated, assuming one day with 300 late events, 72 repeats counted again and 230 corrections"
    rows={[
      { figure: "Delivered truth", orders: count(DELIVERED) },
      { figure: "Daily: the truth less 230 corrected", orders: count(dailyCount(DELIVERED, DAY)) },
      { figure: "Live: the truth less 300 late plus 72 repeated", orders: count(liveCount(DELIVERED, DAY)) },
      { figure: "Live minus daily", orders: signed(liveCount(DELIVERED, DAY) - dailyCount(DELIVERED, DAY)) },
      { figure: "The causes: -300 + 72 + 230", orders: signed(-DAY.late + DAY.repeated + DAY.corrected) },
    ]}
  />
);

export const States = () => (
  <Rows
    caption="The states of a day"
    rows={[
      { state: "live", "from when": "the stream job is the only source", "read by": "operations", "changes by": "the next window" },
      { state: "closed", "from when": "the build passed reconciliation and swapped", "read by": "finance and the dashboard", "changes by": "a new closed version, for 7 days" },
      { state: "final", "from when": "7 days after the close", "read by": "month-end reports", "changes by": "a restated version" },
      { state: "restated", "from when": "a final day is published again", "read by": "whoever needs the newest", "changes by": "a later restatement" },
    ]}
  />
);

const BROKEN = [
  ["Late events dropped by the live window", "the quarantine topic's count rises, and the daily figure is above the live one", "the daily path counts them and corrects the day. To show them sooner, widen the allowed lateness, which holds more state"],
  ["A repeated event counted twice", "the live figure is above the daily one by the repeat counter, after a job start with no state", "start the job from its last checkpoint next time, because the state removes repeats while a window is open. The daily path counts each order once, so the day corrects itself"],
  ["A support correction after delivery", "the daily figure is below the live one by the correction count", "none for the day, because the daily path wins. Tell whoever stored the day: a closed or final day gets a new version, never an edit"],
  ["A courier never ends a shift", "the open-shift counter rises and live utilisation is below the daily figure", "the daily path closes the shift at the courier's last event plus 30 minutes and counts it, and the app's owner fixes the app"],
  ["The day boundary differs", "the 00:00 window differs between the paths", "one time zone in the definition, and a contract test that covers 23:55 to 00:20 and a clock-change day"],
  ["A crash between the swap and the state", "the rows are published and the state is still live", "run the daily job again: it rebuilds the day from the same recorded position and, if this version is already live, sets the state without a second swap"],
  ["The feed is behind at build time", "for orders or for shifts, the newest applied updated_at is behind the newest one read from PostgreSQL after 01:00", "the build waits and retries every 30 minutes, and at 06:00 it alerts. The on-call engineer starts it once the feed has caught up. Meanwhile finance sees not loaded, never 0, and the dashboard keeps the live figure, provisional"],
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
