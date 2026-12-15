// The tables of the page. The wording is content/claims/g13.md; the sizes are arithmetic from the assumed inputs in rules.ts.
// Nothing here is run.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import {
  CLICK_TTL_SECONDS, EVENT_BYTES, IMPRESSIONS_DAY, CLICK_SHARE, IMPRESSION_TTL_SECONDS, ITEM_BYTES, PEAK_FACTOR, ROW_BYTES, SCALE, COMPRESSION, RAW_KEEP_DAYS,
  adMinutesDay, averageRate, bytesDay, catchUp, checkpointSeconds, eventsDay, gb, idState, keepUp, mb, peakRate, round, storeItems, windowState, CONSUMER_RATE,
} from "./rules";

const count = (n: number) => n.toLocaleString("en-US");
const AVERAGE = averageRate(IMPRESSIONS_DAY, CLICK_SHARE);
const PEAK = peakRate(AVERAGE, PEAK_FACTOR);
const CLICK_IDS = idState(200, CLICK_TTL_SECONDS);
const IMPRESSION_IDS = idState(60_000, IMPRESSION_TTL_SECONDS);
const WINDOWS = windowState(100_000);
const STATE_MB = round(mb(WINDOWS + CLICK_IDS + IMPRESSION_IDS), 1);
// At 10 times the events only the ids grow; the ad-minute windows count ads and minutes.
const STATE_MB_10 = round(mb(WINDOWS) + SCALE * mb(CLICK_IDS + IMPRESSION_IDS), 1);
const DAY_RAW_GB = gb(bytesDay(eventsDay(IMPRESSIONS_DAY, CLICK_SHARE), EVENT_BYTES));
const RAW_COMPRESSED = DAY_RAW_GB / COMPRESSION;
const AD_MINUTES = adMinutesDay(50_000);

export const Size = () => (
  <Rows
    caption="Estimated, assuming 1,728,000,000 impressions a day, 1 percent clicks, a peak of 3 times the average, 200 bytes an event and 5,000 events a second for one consumer"
    rows={[
      { quantity: "Events a second, average", value: count(AVERAGE) },
      { quantity: "Events a second, peak", value: count(PEAK) },
      { quantity: "Bytes a second at the peak", value: `${round(mb(PEAK * EVENT_BYTES), 2)} MB` },
      { quantity: "Partitions to keep up at the peak", value: String(keepUp(PEAK, CONSUMER_RATE)) },
      { quantity: "Partitions to catch up after a 1 hour outage", value: String(catchUp(PEAK, 3_600, 1, CONSUMER_RATE)) },
    ]}
  />
);

export const State = () => (
  <Rows
    caption="Estimated, assuming 100,000 active ads at the peak, 116 bytes an ad-minute, 50 bytes an event id and a checkpoint written at 100 MB a second in all"
    rows={[
      { quantity: "Window state: 100,000 ads, 7 windows each", value: `${round(mb(WINDOWS), 1)} MB` },
      { quantity: "Click ids, kept 26 hours, 200 a second", value: `${round(mb(CLICK_IDS), 0)} MB` },
      { quantity: "Impression ids, kept 5 minutes, 60,000 a second", value: `${round(mb(IMPRESSION_IDS), 0)} MB` },
      { quantity: "All state, over 32 subtasks", value: `${count(STATE_MB)} MB` },
      { quantity: "A full checkpoint, against a 60 second interval", value: `${round(checkpointSeconds(STATE_MB), 1)} s` },
    ]}
  />
);

export const Storage = () => (
  <Rows
    caption="Estimated, assuming 50,000 active ads in an average minute, items of 100 bytes, rows of 40 bytes and 5 to 1 compression in the lake"
    rows={[
      { quantity: "Dashboard store, 120 minutes kept", value: `${round(mb(storeItems(50_000, 120) * ITEM_BYTES), 0)} MB; ${round(gb(storeItems(100_000, 120) * ITEM_BYTES), 1)} GB at the peak` },
      { quantity: "The same with the 180 minute expiry margin", value: `${round(mb(storeItems(50_000, 180) * ITEM_BYTES), 0)} MB; ${round(gb(storeItems(100_000, 180) * ITEM_BYTES), 1)} GB at the peak` },
      { quantity: "Dashboard store, written a day", value: `${count(AD_MINUTES)} items, ${round(gb(AD_MINUTES * ITEM_BYTES), 1)} GB` },
      { quantity: "Lake minute rows", value: `${round(gb(AD_MINUTES * ROW_BYTES) / COMPRESSION, 3)} GB a day, ${round((gb(AD_MINUTES * ROW_BYTES) / COMPRESSION) * 365, 0)} GB a year` },
      { quantity: "Raw events in the lake", value: `${round(RAW_COMPRESSED, 1)} GB a day, ${round((RAW_COMPRESSED * 365) / 1000, 1)} TB a year; ${round((RAW_COMPRESSED * RAW_KEEP_DAYS) / 1000, 0)} TB in 400 days` },
    ]}
  />
);

export const Minute = () => (
  <Rows
    caption="Estimated, assuming a bound of 10 seconds and 5 minutes of allowed lateness: window 10:20 of ad a17"
    rows={[
      { "highest event time": "10:20:00", "what happens": "the window opens; the store is written every 5 seconds" },
      { "highest event time": "10:21:10", "what happens": "the watermark, 10:21:00, passes the end: the window is first complete" },
      { "highest event time": "10:24:30", "what happens": "a click of 10:20:40 arrives: the watermark is 10:24:20, so it counts and the window fires again" },
      { "highest event time": "10:26:10", "what happens": "the watermark reaches 10:26:00: the window is purged" },
      { "highest event time": "10:26:30", "what happens": "a click of 10:20:40 arrives: dropped from the live count and sent to the side output" },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="How the dashboard and the bill are made"
    rows={[
      { choice: "One streaming path for both", "right when": "the bill can be a few minutes late and the sink accepts corrections", "does not give": "a closed day restated from raw; costs state for every id" },
      { choice: "Stream for the dashboard, batch for the bill (ours)", "right when": "the bill must be reproducible and a day can be recomputed from raw", "does not give": "a bill within minutes" },
      { choice: "Batch only", "right when": "the dashboard may be as old as the lake's commit interval", "does not give": "a dashboard within seconds; it needs no stream state" },
    ]}
  />
);

export const PipelineTables = () => (
  <Rows
    caption="What the pipeline writes"
    rows={[
      { table: "dashboard items", "one row is": "an ad and a minute: impressions and clicks", "written by": "the stream job" },
      { table: "ad_events_raw", "one row is": "one receipt of one event, with its receipt id", "written by": "the raw writer" },
      { table: "collector_manifests", "one row is": "a collector and a receive minute: how many events it accepted", "written by": "the collectors" },
    ]}
  />
);

export const BillingTables = () => (
  <Rows
    caption="What billing writes"
    rows={[
      { table: "billing_minutes", "one row is": "one ad-minute of a version: impressions and clicks", "written by": "the billing task" },
      { table: "billing_day", "one row is": "a billing day: its state, current version, snapshot id and any accepted gap", "written by": "the billing task" },
      { table: "billing_counts", "one row is": "a collector and receive minute of a version: the manifest and receipt counts the close checked", "written by": "the billing task" },
      { table: "late_unbilled", "one row is": "events stored but never billed, per ad and day", "written by": "the billing task" },
      { table: "invoice_lines", "one row is": "one line of an invoice: invoice, ad, day, version, amount", "written by": "the invoice task" },
    ]}
  />
);

export const Example = () => (
  <Rows
    caption="Estimated, assuming 2.00 for 1,000 impressions and 0.40 for a click: ad a17 on 14 March"
    rows={[
      { line: "Impressions", count: "1,200,000", amount: "2,400.00" },
      { line: "Clicks", count: "14,000", amount: "5,600.00" },
      { line: "Version 1, the bill", count: "-", amount: "8,000.00" },
      { line: "Version 2, 150 more clicks", count: "14,150 clicks", amount: "+60.00 on the next invoice" },
    ]}
  />
);

export const Scale = () => (
  <Rows
    caption="Estimated, with the same assumptions at 10 times the events on the same ads"
    rows={[
      { quantity: "Peak events a second", now: count(PEAK), "10 times": count(PEAK * SCALE) },
      { quantity: "Partitions to keep up", now: String(keepUp(PEAK, CONSUMER_RATE)), "10 times": String(keepUp(PEAK * SCALE, CONSUMER_RATE)) },
      { quantity: "Partitions to catch up after 1 hour", now: String(catchUp(PEAK, 3_600, 1, CONSUMER_RATE)), "10 times": String(catchUp(PEAK * SCALE, 3_600, 1, CONSUMER_RATE)) },
      { quantity: "All state", now: `${count(STATE_MB)} MB`, "10 times": `${count(STATE_MB_10)} MB` },
      { quantity: "A full checkpoint, 60 second interval", now: `${round(checkpointSeconds(STATE_MB), 1)} s`, "10 times": `${round(checkpointSeconds(STATE_MB_10), 1)} s` },
    ]}
  />
);

const BROKEN = [
  ["A viral ad on a key that groups by ad", "one partition's lag grows while the others stay near zero", "key the topic by event id, and split the hot ad's key for counting"],
  ["An impression is retried after its 5 minute dedupe window, while its live window is still open", "the live total is above the final total for the ad-day", "none for the bill, which removes repeats over the whole day; widen the window only if the gap is common, and pay for the state"],
  ["A device sends clicks 20 hours late", "the late count of the side output grows and the live total is below the final total", "expected: the bill counts them when they are received within the retry limit and the cutoff"],
  ["A collector misses a minute's manifest", "the day stays provisional after its cutoff, and an alert names it", "restore or re-send the manifest; a person may decide to close the day with a known gap, and a manual run of the billing task marks it accepted, never silently final"],
  ["The raw writer is behind", "the raw count is below the manifest count for recent minutes", "catch up before Kafka's retention of 168 hours by default ends, while the close waits; the platform on-call replays the raw writer from Kafka and resets its consumer offsets, and the billing task never resets offsets"],
  ["A day is restated after its invoice", "an adjustment line appears on the next invoice", "none: the invoice is not edited"],
  ["Two billing runs overlap", "none: the second is skipped, and a repeated skip alerts", "check the run that is still going"],
  ["A collector replays after the cutoff", "events received after the cutoff appear in late_unbilled and not in a bill", "the dispute process; the rule that a later event is never billed stays"],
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
