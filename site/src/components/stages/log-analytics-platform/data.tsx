// The tables of the page. The wording is content/claims/j1.md; every figure is arithmetic from the assumed inputs in rules.ts.
// Nothing here is run.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import {
  COLUMNS_READ, COMPRESSION, DAY_BYTES, LARGE_RATE, LINE_BYTES, PARTITIONS, PEAK_FACTOR, PRICE_CREDIT, PRICE_IA, PRICE_STANDARD, SERVICES, TASK_RATE, XSMALL_RATE,
  averageFileBytes, catchUp, compressedGb, credits, filesDay, keepUp, keptTb, linesDay, mbPerSecond, month, perSecond, price, round, seconds, windowMb,
} from "./rules";

const count = (n: number) => n.toLocaleString("en-US");
const PEAK = PEAK_FACTOR * mbPerSecond(DAY_BYTES);
const DAY_GB = compressedGb(DAY_BYTES, COMPRESSION);
const at =(peak: number) => [keepUp(peak, TASK_RATE), catchUp(peak, 3_600, 3_600, TASK_RATE)];

export const Size = () => (
  <Rows
    caption="Estimated, assuming 2 TB a day, 500 bytes a line, a peak of 3 times the average, 10 MB a second for one sink task and 5 to 1 compression"
    rows={[
      { quantity: "Lines a second, average", value: count(Math.round(perSecond(linesDay(DAY_BYTES, LINE_BYTES)))) },
      { quantity: "Bytes a second at the peak", value: `${round(PEAK, 2)} MB` },
      { quantity: "Partitions to keep up at the peak", value: String(keepUp(PEAK, TASK_RATE)) },
      { quantity: "Partitions to catch up after a 1 hour outage", value: String(catchUp(PEAK, 3_600, 3_600, TASK_RATE)) },
      { quantity: "Compressed in the lake", value: `${DAY_GB} GB a day, ${DAY_GB * 90 / 1_000} TB in 90 days` },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="The choices of this page and the alternative to each"
    rows={[
      { choice: "Key by service (ours), or by host", "right when": "service: a service's lines keep their order; host: load must spread over hosts", "does not give": "host: 9,600 files a commit instead of 400" },
      { choice: "Layout by day and service (ours), or by hour only", "right when": "service: searches name a service; hour: they rarely do", "does not give": "hour: a search reads 20 times more for the largest service" },
      { choice: "Commit every 60 seconds (ours), or every 5 minutes", "right when": "60 seconds: about 2 minutes of freshness; 5 minutes: 5.5 minutes will do", "does not give": "60 seconds: 5 times the files and puts" },
      { choice: "Standard-IA after 30 days (ours), or Standard", "right when": "IA: whole-range scans are rare, under 18 a month; Standard: more often", "does not give": "IA: a retrieval fee on old reads" },
      { choice: "Standard warehouse for search (ours), or interactive", "right when": "interactive: many people search at once and a few seconds matter", "does not give": "interactive: a 5 second limit and 1 hour minimum uptime" },
    ]}
  />
);

export const LogTables = () => (
  <Rows
    caption="What the platform writes"
    rows={[
      { table: "app_logs", "one row is": "one log line, heartbeat or drop notice", "written by": "the sink appends; the job rewrites, deletes and expires" },
      { table: "log_day_status", "one row is": "a day: provisional, final or accepted, with a snapshot id", "written by": "the maintenance job" },
      { table: "collector_roster", "one row is": "one host in the deployment inventory", "written by": "the platform team" },
      { table: "day_decisions", "one row is": "a day, an accepted gap and who accepted it", "written by": "a platform engineer" },
    ]}
  />
);

const LAYOUTS = [
  ["(a) hour only", 24],
  ["(b) day, service (ours)", SERVICES],
  ["(c) hour, service", SERVICES],
  ["(d) hour, service, by host", PARTITIONS * SERVICES],
] as const;

const fileSize = (bytes: number) => (bytes >= 100_000 ? `${round(bytes / 1_000_000, bytes >= 10_000_000 ? 1 : 2)} MB` : `${Math.round(bytes / 1_000)} KB`);

export const Layouts = () => (
  <Rows
    caption="Estimated, assuming 400 GB a day compressed, 24 sink tasks, 400 services and a commit every 60 seconds"
    rows={LAYOUTS.map(([layout, perCommit]) => ({
      layout,
      "a commit": count(perCommit),
      "a day": count(filesDay(perCommit)),
      "file size": fileSize(averageFileBytes(DAY_GB * 1_000_000_000, filesDay(perCommit))),
    }))}
  />
);

const SERVICE_MB = windowMb(DAY_GB, 0.05, 15);
const ALL_MB = windowMb(DAY_GB, 1, 15);
const readMb = (mb: number) => (mb >= 1_000 ? `${round(mb / 1_000, 1)} GB` : `${Math.round(mb)} MB`);
const TRACE_GB = DAY_GB * 0.04;

export const Reads = () => (
  <Rows
    caption="Estimated, assuming an X-Small that reads 200 MB a second, and compressed columns of 6 percent for ts, service and level, 4 percent for trace_id and 80 percent for message"
    rows={[
      { search: "checkout, last 15 minutes, words in message", reads: `about ${readMb(SERVICE_MB * COLUMNS_READ)}`, time: `${round(seconds(SERVICE_MB * COLUMNS_READ, XSMALL_RATE), 1)} s` },
      { search: "the same without the service partition (time only)", reads: `about ${readMb(ALL_MB * COLUMNS_READ)}`, time: `${Math.round(seconds(ALL_MB * COLUMNS_READ, XSMALL_RATE))} s` },
      { search: "one trace_id, all services, 24 hours", reads: `${round(TRACE_GB, 0)} GB`, time: `${Math.round(seconds(TRACE_GB * 1_000, XSMALL_RATE))} s` },
      { search: "one trace_id, all services, 7 days", reads: `${round(TRACE_GB * 7, 0)} GB`, time: `${Math.round(seconds(TRACE_GB * 7 * 1_000, XSMALL_RATE))} s` },
      { search: "the completeness check for 15 minutes", reads: `${Math.round(ALL_MB * 0.1)} MB`, time: `${round(seconds(ALL_MB * 0.1, XSMALL_RATE), 1)} s` },
    ]}
  />
);

const TB_90 = DAY_GB * 90 * 1_000;
const scan = (mb: number, rate: number, perHour: number) => ({ s: seconds(mb, rate), c: credits(seconds(mb, rate), perHour) });
const cost = (c: number) => `${round(c, 2)} credits, ${price(c * PRICE_CREDIT)}`;
const tb = (mb: number) => `${round(mb / 1_000_000, 2)} TB`;
const THREE = TB_90 * 0.06;
const ONE = THREE * 0.05;

export const Scans = () => {
  const all = scan(TB_90, LARGE_RATE, 8);
  const three = scan(THREE, LARGE_RATE, 8);
  const small = scan(THREE, XSMALL_RATE, 1);
  const one = scan(ONE, LARGE_RATE, 8);
  return (
    <Rows
      caption="Estimated, assuming 36 TB over 90 days, a Large that reads 1.6 GB a second at 8 credits an hour, and 3.00 a credit"
      rows={[
        { scan: "All columns, Large", reads: tb(TB_90), time: `${count(all.s)} s (${round(all.s / 3_600, 2)} h)`, cost: cost(all.c) },
        { scan: "Three columns, Large", reads: tb(THREE), time: `${count(three.s)} s`, cost: cost(three.c) },
        { scan: "Three columns, X-Small", reads: tb(THREE), time: `${count(small.s)} s (${round(small.s / 3_600, 2)} h)`, cost: cost(small.c) },
        { scan: "Three columns, one service, Large", reads: `${round(ONE / 1_000, 0)} GB`, time: `${round(one.s, 1)} s`, cost: cost(one.c) },
      ]}
    />
  );
};

export const Dates = () => (
  <Rows
    caption="Estimated, assuming a 30 day move, a 90 day table and a nightly run at 07:30: day 14 March of checkout"
    rows={[
      { when: "14 March, 10:20", "what happens": "an engineer searches checkout for the last 15 minutes and reads about 179 MB" },
      { when: "14 March, 11:00", "what happens": "a host that was offline for 3 hours sends its buffer, and its lines join 14 March" },
      { when: "15 March, about 07:40", "what happens": "the 07:30 check commits: the day is final, and compaction follows" },
      { when: "about 14 April", "what happens": "the day's objects move to Standard-IA" },
      { when: "13 June, 07:30", "what happens": "the day leaves the table; its files leave storage in the run of 16 June at the latest" },
    ]}
  />
);

const HOT = 30 * DAY_GB;
const WARM = 60 * DAY_GB;
export const Warm = () => (
  <Rows
    caption="Estimated, assuming 400 GB a day, 0.023 a GB-month in Standard and 0.0125 in Standard-IA"
    rows={[
      { tier: "Days 1 to 30, Standard", stored: `${count(HOT)} GB`, "a month": price(month(HOT, PRICE_STANDARD)) },
      { tier: "Days 31 to 90, Standard-IA", stored: `${count(WARM)} GB`, "a month": price(month(WARM, PRICE_IA)) },
      { tier: "All 90 days in Standard", stored: `${count(HOT + WARM)} GB`, "a month": price(month(HOT + WARM, PRICE_STANDARD)) },
      { tier: "Saved by the move", stored: "-", "a month": price(month(HOT + WARM, PRICE_STANDARD) - month(HOT, PRICE_STANDARD) - month(WARM, PRICE_IA)) },
    ]}
  />
);

const peakAt = (n: number) => PEAK * n;
const mbOrGb = (mb: number) => (mb >= 1_000 ? `${round(mb / 1_000, 2)} GB` : `${round(mb, mb < 100 ? 2 : 1)} MB`);

export const Scale = () => (
  <Rows
    caption="Estimated, with the same assumptions at 10 and 100 times the volume"
    rows={[
      { quantity: "Peak bytes a second", now: mbOrGb(peakAt(1)), "10 times": mbOrGb(peakAt(10)), "100 times": mbOrGb(peakAt(100)) },
      { quantity: "Partitions to keep up, to catch up after 1 hour", now: at(peakAt(1)).join(", "), "10 times": at(peakAt(10)).map(count).join(", "), "100 times": at(peakAt(100)).map(count).join(", ") },
      { quantity: "Storage a month, hot and warm", now: price(month(HOT, PRICE_STANDARD) + month(WARM, PRICE_IA)), "10 times": price(10 * (month(HOT, PRICE_STANDARD) + month(WARM, PRICE_IA))), "100 times": price(100 * (month(HOT, PRICE_STANDARD) + month(WARM, PRICE_IA))) },
      { quantity: "A 90 day scan, three columns", now: cost(scan(THREE, LARGE_RATE, 8).c), "10 times": cost(scan(THREE * 10, LARGE_RATE, 8).c), "100 times": cost(scan(THREE * 100, LARGE_RATE, 8).c) },
      { quantity: "Kafka at 24 hours, 3 copies", now: `${count(keptTb(2, 1, 3))} TB`, "10 times": `${count(keptTb(20, 1, 3))} TB`, "100 times": `${count(keptTb(200, 1, 3))} TB` },
    ]}
  />
);

const BROKEN = [
  ["A service floods its partition (debug logging, a loop)", "one partition's lag and byte rate climb while the other tasks have spare capacity they cannot lend", "the collector's cap drops the excess and counts it; split the key; fix the service"],
  ["A collector restarts and sends buffered lines again, or the sink is replayed", "count is above count distinct for a host and minute; a replay is in the platform on-call's log", "nothing in the table: remove duplicates at read by line id"],
  ["A service changes the type of a key", "nothing fails while the key is in fields; a promoted column starts to hold nulls or breaks a cast", "read it as text, and add a new column instead of retyping"],
  ["A collector was offline for 3 hours and sends its buffer", "the host's heartbeats stop, complete through stops at its last minute and then moves on as lines land, and new small files appear in today's partitions", "wait, because the next night compacts them; a buffer older than 6 hours was dropped and shows in a drop notice"],
  ["The sink is down for hours", "consumer lag grows and the newest snapshot is older than 3 minutes", "restart it, and the backlog clears at the spare rate; a gap longer than the 24 hour retention loses records"],
  ["The commit interval is cut to 10 seconds to look fresher", "files, put requests and snapshots a day are 6 times higher", "lengthen it, and compact"],
  ["Compaction and a late append meet, or two job runs overlap", "the job fails validation, or the second run waits because the scheduler creates no second active run", "rerun the failed run, and the append waits for the next night"],
  ["Deleted data does not leave storage", "the oldest snapshot is older than 3 days, a tag references one, or a lifecycle rule is late", "expire; remove the tag; the lifecycle path has no completion time"],
  ["A long analyst query outlives the snapshot it loaded", "the query fails reading a missing file", "keep the expiry age above the longest query, and refresh the Snowflake table before the snapshot expires"],
  ["A service writes a wrong ts (its own bug or format)", "lines have ts replaced by the read time, and the share of replaced values rises", "fix the service; the original is kept in fields"],
  ["A host's clock is wrong, so the ts rule does not fire", "if its clock runs behind, complete through is held back by that host, and either way its read minute differs from the commit times of the snapshots that add its lines", "fix the clock; its lines keep the wrong times and count under those minutes, so the days they name may reopen"],
  ["A heartbeat is missing for a minute", "the day stays provisional after its cutoff, and an alert names it", "restore the collector's count, or a person records in day_decisions that the gap is accepted, and the next run sets the day accepted with the gap, never final"],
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
