// The tables of the question; sizes are computed from rules.ts.
import { Rows } from "@/components/page/data-blocks";
import { SIZES } from "./rules";

const count = (n: number) => n.toLocaleString("en-US");
// Decimal units: 1 TB is 10^12 bytes.
const unit = (bytes: number, size: number, name: string) => `${+(bytes / size).toFixed(1)} ${name}`;
const GB = 1e9;
const TB = 1e12;

export const Rates = () => (
  <Rows
    stack={false}
    caption="Estimated, assuming 1,000,000 visits a day, 40 events a visit, 1 KB an event"
    rows={[
      { quantity: "Events a day", value: count(SIZES.perDay) },
      { quantity: "Average a second", value: `about ${count(SIZES.perSecond)}` },
      { quantity: "Busiest second", value: `about ${count(SIZES.peak)}` },
      { quantity: "Data a day", value: unit(SIZES.bytesPerDay, GB, "GB") },
    ]}
  />
);

export const Kept = () => (
  <Rows
    stack={false}
    caption="Estimated storage, before compression and headroom"
    rows={[
      { kept: "Event rows, 90 days", size: unit(SIZES.rows90, TB, "TB") },
      { kept: "Kafka, 7 days, 3 copies", size: unit(SIZES.kafka7x3, GB, "GB") },
    ]}
  />
);

export const TenTimes = () => (
  <Rows
    stack={false}
    caption="Estimated, today and with 10 times the traffic"
    rows={[
      { quantity: "Rebuild reads", today: unit(SIZES.rebuild, 1e6, "million"), "10 times": unit(SIZES.rebuild * 10, GB, "billion") },
      { quantity: "Busiest events/s", today: count(SIZES.peak), "10 times": count(SIZES.peak * 10) },
      { quantity: "Flink slots", today: count(SIZES.slots), "10 times": count(SIZES.slotsTen) },
    ]}
  />
);

export const EventTables = () => (
  <Rows
    stack={false}
    caption="Event tables"
    rows={[
      { table: "event_raw", "one row is": "a message, resends too. Key: none, append only" },
      { table: "event", "one row is": "the kept copy: visit, name, product, order id, device and received time. Key: event_id" },
      { table: "blocked_visit", "one row is": "a visit left out of daily numbers. Key: session_id" },
      { table: "funnel_day", "one row is": "a day's step: visits, events. Key: day, step" },
    ]}
  />
);

export const ReportTables = () => (
  <Rows
    stack={false}
    caption="Order and report tables"
    rows={[
      { table: "order_copy", "one row is": "an order as last exported. Key: order_id" },
      { table: "loaded_day", "one row is": "an order day whose export succeeded. Key: day" },
      { table: "capture_day", "one row is": "a day: paid orders, and those confirmed by an event. Key: day" },
      { table: "live counts (DynamoDB)", "one row is": "a step in a minute. Key: step, minute" },
    ]}
  />
);

const faults = (caption: string, rows: [string, string, string][]) => (
  <Rows caption={caption} rows={rows.map(([fault, notice, repair]) => ({ fault, "you notice": notice, "you repair": repair }))} />
);

export const EventFaults = () =>
  faults("Faults in the events", [
    ["Broken release: events refused", "rejected events rise; capture rate or live ratio falls", "fix the check or the app; replay what now passes, within the 14 days Kafka keeps it"],
    ["Dead pay button", "confirmations vanish while checkout starts continue", "roll the release back; paid orders against a normal day estimate the lost sales"],
    ["Duplicate storm", "raw rows per kept row rises", "within 7 days of the kept copy, nothing: daily numbers count one"],
    ["Bots", "views jump with few visits behind them", "block their visit ids and rebuild the days"],
  ]);

export const PipelineFaults = () =>
  faults("Faults in the pipeline", [
    ["One-row task stopped", "age of its last successful run grows", "resume; if the Snowflake stream went stale, see below"],
    ["Loader stopped", "raw rows stop arriving", "fix within the 7 days Kafka keeps events"],
    ["Collector or Kafka down", "live checker: no live data; capture rate low", "apps hold and resend; what a device cannot keep is lost"],
    ["Order export failed, short or empty", "the 06:00 check: day not loaded", "rerun the job; the order copy was left as it was"],
  ]);
