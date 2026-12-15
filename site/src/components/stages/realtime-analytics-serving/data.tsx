// The store table, the choice table, the sizing, the failures and the follow-ups. Wording is content/claims/f4.md.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { gigabytesPerYear, items, megabytes, requestsPerSecond, seamLagMinutes, writesPerMinute } from "./rules";

export const Stores = () => (
  <Rows
    caption="Three stores to serve a dashboard from"
    rows={[
      {
        Store: "DynamoDB",
        "Fresh as": "The stream job's write, flushed within 5 seconds by default",
        Query: "Single-digit milliseconds at any scale, for one partition key and a range of minutes",
      },
      {
        Store: "Interactive warehouse",
        "Fresh as": "As fresh as the lake table it reads, or the lag target of an interactive table, 60 seconds at least",
        Query: "Low latency and high concurrency, with a 5-second runtime limit",
      },
      {
        Store: "Lake table",
        "Fresh as": "The lake commit interval plus the 30-second metadata refresh",
        Query: "Runs 8 statements at once by default, then queues the rest",
      },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="Four ways to serve the recent minutes"
    rows={[
      { Choice: "Key-value store", "Right when": "The questions are lookups by key in a fixed shape and many people ask at once", "What to check or pay": "A key that spreads writes, a precomputed item for anything across stations, and a seam" },
      { Choice: "Interactive warehouse", "Right when": "The same Snowflake tables must be sliced in ways you cannot precompute, and a lag of a minute or more is fine", "What to check or pay": "The 5-second limit with a fallback warehouse, a 1-hour minimum auto-suspend and a cold cache after a resume" },
      { Choice: "Lake table", "Right when": "Few people ask", "What to check or pay": "The default of 8 statements at once, so more readers queue" },
      { Choice: "OLAP engine", "Right when": "Hundreds of readers a second slice fresh raw events by filters you cannot list in advance", "What to check or pay": "Batched inserts, a sort key that fits the filters, and a cluster to run" },
    ]}
  />
);

const count = (n: number) => n.toLocaleString("en-US");
const STATIONS = 600;
const FIRES = 6;
const KEPT = 120;
const BYTES = 100;
const VIEWERS = 5_000;
const REFRESH = 10;
const LAG = [1, 2, 10, 5];
const lag = seamLagMinutes(LAG);
const perDay = items(STATIONS, 1_440);
const mbPerDay = megabytes(perDay, BYTES);
const writes = writesPerMinute(STATIONS, FIRES);

export const Sizes = () => (
  <>
    <p>
      <strong>Estimated, assuming</strong> {STATIONS} stations, one-minute windows, our trigger firing each open window every 10 seconds ({FIRES} writes a minute, and a late element within the 2 minutes adds one more), items of about {BYTES} bytes (under 1 KB, so one write unit each, and the one progress item is ignored), {count(VIEWERS)} viewers refreshing every {REFRESH} seconds, a lake commit every 10 minutes and raw files rolled every 5 minutes.
    </p>
    <Rows
      caption="Writes, items, requests and the seam's lag"
      rows={[
        { Quantity: "Writes to the serving store", Result: `${STATIONS} x ${FIRES} = ${count(writes)} a minute, ${writes / 60} a second, ${writes / 60} write units a second` },
        { Quantity: `Serving store, the ${KEPT} minutes the API reads`, Result: `${STATIONS} x ${KEPT} = ${count(items(STATIONS, KEPT))} items x ${BYTES} bytes = ${megabytes(items(STATIONS, KEPT), BYTES)} MB. Expired items stay until DynamoDB deletes them, so the table holds more: each day not yet deleted adds the items and megabytes of the lake row.` },
        { Quantity: "Lake table", Result: `${STATIONS} x ${count(1_440)} = ${count(perDay)} items x ${BYTES} bytes = ${mbPerDay} MB a day, ${mbPerDay} MB x 365 = ${gigabytesPerYear(mbPerDay).toFixed(1)} GB a year` },
        { Quantity: "Read requests", Result: `${count(VIEWERS)} / ${REFRESH} = ${requestsPerSecond(VIEWERS, REFRESH)} a second` },
        { Quantity: "Seam lag", Result: `${LAG.join(" + ")} = ${lag} minutes, plus the run and the 30-second refresh: about ${lag + 1} against ${KEPT} retained` },
      ]}
    />
    <Reveal label="Show where the seam's lag comes from and how long a stall can last">
    <p className="mt-4">
      The seam trails now by up to 1 minute (the minute itself), 2 minutes of lateness, 10 minutes between lake commits and 5 minutes between file rolls. A stalled lake job leaves about {KEPT} - {lag + 1} = {KEPT - lag - 1} minutes before part of the range is in neither side. Raising the serving window to 170 minutes, still inside the 180-minute item expiry, gives 170 - {lag + 1} = {170 - lag - 1}.
    </p>
    </Reveal>
  </>
);

const BROKEN = [
  [
    "The stream job restarts and replays",
    "Any minute written after the last checkpoint, open or already closed, shows a lower count for a moment.",
    "None is needed: it converges as the replay passes. A short checkpoint interval limits how many events are read again.",
  ],
  [
    "Late events are dropped by the stream job",
    "The serving count is below the lake's for a closed minute, and the number jumps at the seam.",
    "This is expected. Show the last minutes as still counting, and compare serving to lake per minute once each has crossed the seam.",
  ],
  [
    "The lake job stalls past the serving window",
    "The seam is older than the 120-minute window, and the API says history delayed.",
    "Restart the lake job. Raise the serving window while it catches up, up to 170 minutes: it must stay inside the 180-minute item expiry, which items already written keep.",
  ],
  [
    "Writes keep failing and the job goes on",
    "The sink's send-error counter rises, backpressure builds and the counts lag while the sink retries.",
    "Keep failOnError false so the retries go on, and fix the key or the capacity of the throttled table. Setting it to true would turn each throttle into a restart.",
  ],
  [
    "One partition key takes all writes",
    "WriteKeyRangeThroughputThrottleEvents rises while the table total is far below its limits.",
    "Key by station, or add a random suffix.",
  ],
  [
    "The stream job stops or falls behind",
    "The progress item falls behind now, and Kafka consumer lag grows.",
    "Restart from the last checkpoint. Minutes after the progress item show as delayed, not zero.",
  ],
] as const;

export const Failures = () => (
  <>
    {BROKEN.map(([what, notice, repair]) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}</p>
        <p>Repair: {repair}</p>
      </Reveal>
    ))}
  </>
);

const ASKED = [
  [
    "How do the recent and the history parts meet without double counting?",
    "A seam minute taken from the lake's snapshot, each minute read from one side only, read once per request.",
    "Union and dedupe.",
  ],
  [
    "Why does the number change a few minutes later?",
    "The stream job drops events past its lateness, the lake counts them, and the minute crosses the seam.",
    "Eventual consistency.",
  ],
  [
    "Which store would you pick?",
    "By freshness, latency and concurrency with the query shape: key lookups with many readers, a key-value store. Flexible slices, an interactive warehouse. Few readers, the lake.",
    "The fastest database.",
  ],
  [
    "What if the stream job fails?",
    "It restarts from a checkpoint and the puts are idempotent, so a minute can show a lower count for a moment. The sink retries failed writes itself, so alert on its send errors.",
    "It retries.",
  ],
] as const;

export const FollowUps = () => (
  <>
    {ASKED.map(([question, strong, weak]) => (
      <Reveal key={question} label={question}>
        <p>Strong: {strong}</p>
        <p>Weak: {weak}</p>
      </Reveal>
    ))}
  </>
);
