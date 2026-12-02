// The lesson's tables and worked answers, every figure computed from stated inputs (content/claims/q1.md).
import { Rows } from "@/components/page/data-blocks";
import { ASSUMED, gb, KINESIS, mb, n, size } from "./scenes";

const today = size(1);
const ten = size(10);
const percent = (share: number) => `${Math.round(share * 100)}%`;
const row = (assumption: string, value: string) => ({ Assumption: assumption, Value: value });

export const Traffic = () => (
  <Rows
    stack={false}
    caption="Traffic we assume"
    rows={[
      row("Riders active", `${n(ASSUMED.riders)} a day`),
      row("Events from each rider", `${ASSUMED.eventsPerRider} events a day`),
      row("Size of one event", `${ASSUMED.eventBytes} bytes`),
      row("The busiest second", `${ASSUMED.peakFactor} times the average`),
    ]}
  />
);

export const Keeping = () => (
  <Rows
    stack={false}
    caption="Storage and processing we assume"
    rows={[
      row("Raw events kept", `${ASSUMED.retentionDays} days`),
      row("Copies of every byte", String(ASSUMED.copies)),
      row("Disks planned at most", `${percent(ASSUMED.diskFull)} full`),
      row("Compression in the lake", `${ASSUMED.compression} to 1`),
      row("One consumer processes", `${n(ASSUMED.consumerRate)} events a second`),
    ]}
  />
);

export function Slices() {
  const limit = (what: string, shards: number) => ({ "Limit of one shard": what, Shards: String(shards) });
  const { peak, peakMB, writeShards, headroomShards } = today;
  const full = peak / (writeShards * KINESIS.writeRecords);
  return (
    <>
      <Rows
        caption="Shards needed, one limit at a time: provisioned Amazon Kinesis Data Streams"
        rows={[
          limit(`Writes: ${n(peak)} / ${n(KINESIS.writeRecords)} records`, Math.ceil(peak / KINESIS.writeRecords)),
          limit(`Writes: ${mb(peakMB)} / ${KINESIS.writeMB} MB`, Math.ceil(peakMB / KINESIS.writeMB)),
          limit(`One reader: ${mb(peakMB)} / ${KINESIS.readMB} MB`, Math.ceil(peakMB / KINESIS.readMB)),
          limit(`One reader: ${n(peak)} / ${n(KINESIS.readRecords)} records`, Math.ceil(peak / KINESIS.readRecords)),
        ]}
      />
      <p>
        The write record limit wins: {writeShards} shards. Our design has two readers of every event (the live consumer and the lake loader), which together ask for {n(2 * peak)} records a second: {Math.ceil((2 * peak) / KINESIS.readRecords)} shards, just as many. At {writeShards} shards that read limit is about {percent((2 * peak) / (writeShards * KINESIS.readRecords))} full too, so a reader that fell behind would have almost no room to catch up. A third reader would make reads the limit.
      </p>
      <h3>Leave room above the peak</h3>
      <p>
        {writeShards} provisioned Amazon Kinesis Data Streams shards take {n(writeShards * KINESIS.writeRecords)} records a second against a peak of {n(peak)}, about {percent(full)} full. We choose to fill a shard to at most {percent(KINESIS.fill)}, which gives {headroomShards} shards. This assumes keys spread evenly over shards.
      </p>
    </>
  );
}

const OUTAGE_SECONDS = 3600;

export function CatchUp() {
  const backlog = today.peak * OUTAGE_SECONDS;
  const row = (consumers: number) => {
    const spare = consumers * ASSUMED.consumerRate - today.peak;
    const seconds = backlog / spare;
    return {
      Consumers: String(consumers),
      "Spare capacity": `about ${n(spare)} events a second`,
      "Time to clear": seconds >= 3600 ? `about ${Math.round(seconds / 3600)} hours` : `about ${Math.round(seconds / 60)} minutes`,
    };
  };
  return (
    <>
      <p>After one hour down at peak, about {(backlog / 1e6).toFixed(1)} million events are waiting. Only the capacity above the arrival rate shrinks that pile.</p>
      <Rows stack={false} caption="Clearing the backlog: Apache Kafka consumer group" rows={[row(12), row(24)]} />
    </>
  );
}

const MEMORY_SECONDS = 30;

export const Memory = () => (
  <p>
    Apache Kafka&apos;s own estimate for buffer memory is write throughput times {MEMORY_SECONDS} seconds: about {mb(today.peakMB * MEMORY_SECONDS)} for the {mb(today.peakMB)} a second that producers send at peak, counting one copy of it. With {ASSUMED.copies} copies, the {ASSUMED.copies - 1} follower copies also pull about {mb((ASSUMED.copies - 1) * today.peakMB)} a second between brokers at peak, ignoring compression.
  </p>
);

export const Lake = () => (
  <p>
    At an assumed {ASSUMED.compression} to 1 compression, the lake gains about {gb(today.lakeDayGB)} a day and {today.lakeYearTB.toFixed(1)} TB a year, before the lake&apos;s own copies and old table versions. Measure compression on your own data before you promise the figure.
  </p>
);

const ICEBERG_TARGET = 536_870_912;
const MINUTES_A_DAY = 1440;

export function Freshness() {
  const bytes = today.lakeDayGB * 1e9;
  const choice = (name: string, files: string, average: string, when: string) => ({ Choice: name, "Files a day": files, "Average size": average, "Pick it when": when });
  return (
    <Rows
      caption="Fresh data or fewer files"
      rows={[
        choice("Commit every minute, one writer", `at least ${n(MINUTES_A_DAY)}`, `at most ${mb(bytes / MINUTES_A_DAY / 1e6)}`, "readers need data within minutes; you will run compaction"),
        choice("Fewer, larger files", `about ${Math.ceil(bytes / ICEBERG_TARGET)}`, "near 512 MiB", "a nightly answer is enough"),
      ]}
    />
  );
}

export const WhichWay = () => (
  <ul>
    <li>
      <strong>Size from the peak</strong> for anything live: the stream and its consumers. You pay for capacity that sits idle off-peak.
    </li>
    <li>
      <strong>Size from the daily total</strong> for storage and the lake. It says nothing about speed.
    </li>
    <li>
      <strong>Stop at the floor ({today.writeShards} shards)</strong> for a test setup you can grow in time. A low peak guess or uneven keys get writes rejected.
    </li>
    <li>
      <strong>Plan headroom ({today.headroomShards} shards)</strong> when the peak is a guess or readers must catch up. You pay for more shards.
    </li>
  </ul>
);

export function TenTimes() {
  const row = (quantity: string, now: string, then: string) => ({ Quantity: quantity, Today: now, "At 10 times": then });
  const shards = (s: typeof today) => `${s.writeShards}, or ${s.headroomShards} at ${percent(KINESIS.fill)}`;
  return (
    <Rows
      caption="Today and at 10 times"
      rows={[
        row("Peak events a second", `about ${n(today.peak)}`, `about ${n(ten.peak)}`),
        row("Peak writes a second", `about ${mb(today.peakMB)}`, `about ${mb(ten.peakMB)}`),
        row("Kinesis shards (provisioned)", shards(today), shards(ten)),
        row("Apache Kafka disk", gb(today.diskGB), gb(ten.diskGB)),
        row("Lake, compressed, a year", `${today.lakeYearTB.toFixed(1)} TB`, `${Math.round(ten.lakeYearTB)} TB`),
      ]}
    />
  );
}

// The practice inputs are the questions' own; the answers are worked here.
const d = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 1 });

export function PracticeAnswer({ only }: { only: 1 | 2 | 3 | 4 | 5 }) {
  const [eventsADay, eventBytes] = [86_400_000, 2000];
  const average = eventsADay / 86_400;
  const peak = 3 * average;
  if (only === 1) {
    const byRecords = Math.ceil(peak / KINESIS.writeRecords);
    const byBytes = Math.ceil((peak * eventBytes) / 1e6 / KINESIS.writeMB);
    return (
      <p>
        Average {n(average)} events a second, peak {n(peak)}. Records need {byRecords} shards. Bytes are {n(peak)} x {n(eventBytes)} = {mb((peak * eventBytes) / 1e6)} a second, so {byBytes} shards. The bytes limit binds: {byBytes}. That leaves them full at peak, so plan more: filled to at most {percent(KINESIS.fill)}, {Math.ceil((peak * eventBytes) / 1e6 / (KINESIS.writeMB * KINESIS.fill))} shards.
      </p>
    );
  }
  if (only === 2) {
    const day = (eventsADay * eventBytes) / 1e9;
    const kept = day * 3;
    const copies = kept * 3;
    const disk = copies / 0.6;
    return (
      <p>
        {d(day)} GB a day; x 3 days = {d(kept)} GB; x 3 copies = {d(copies)} GB; / 0.6 = {d(disk)} GB, about {(disk / 1000).toFixed(1)} TB. That leaves out broker indexes and other disk overhead.
      </p>
    );
  }
  if (only === 3) {
    const [writeMB, bytes, readers, shards] = [5.8, 500, 3, 12];
    const records = (writeMB * 1e6) / bytes;
    return (
      <>
        <p>
          No. The writes are {n(records)} records a second. By bytes, three readers take {d(readers * writeMB)} MB a second against {shards} x {KINESIS.readMB} = {shards * KINESIS.readMB} MB: that fits. By records they take {readers} x {n(records)} = {n(readers * records)} a second against {shards} x {n(KINESIS.readRecords)} = {n(shards * KINESIS.readRecords)}: that does not.
        </p>
        <p>
          Counted by records, the reads need {Math.ceil((readers * records) / KINESIS.readRecords)} shards. The other route is enhanced fan-out, which gives each registered consumer its own {KINESIS.readMB} MB a second for each shard; read its limits and price before you count on it. Read calls are one more check.
        </p>
      </>
    );
  }
  if (only === 4) {
    const [capacity, arrival, minutes] = [5000, 4000, 20];
    const backlog = arrival * minutes * 60;
    const spare = capacity - arrival;
    return (
      <p>
        Backlog {n(backlog)} events. Spare capacity is {n(spare)} a second, so it takes {n(backlog / spare)} seconds, {n(backlog / spare / 60)} minutes.
      </p>
    );
  }
  const commits = (24 * 60) / 5;
  const files = commits * 4;
  return (
    <p>
      {n(commits)} commits x 4 writers = {n(files)} files a day. 28.8 GB / {n(files)} = {mb(28.8e9 / files / 1e6)} a file.
    </p>
  );
}
