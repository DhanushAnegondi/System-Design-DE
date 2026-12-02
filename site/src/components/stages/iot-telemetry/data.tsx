// The sizing tables of the question, computed from rules.ts.
import { Rows } from "@/components/page/data-blocks";
import { SIZES } from "./rules";

const count = (n: number) => n.toLocaleString("en-US");
// Decimal units: 1 TB is 10^12 bytes.
const unit = (bytes: number, size: number, name: string) => `${+(bytes / size).toFixed(1)} ${name}`;
const MB = 1e6;
const GB = 1e9;
const TB = 1e12;

export const Tables = () => (
  <Rows
    stack={false}
    caption="Warehouse tables"
    rows={[
      { table: "sensor_registry", "one row is": "a sensor, its interval and dates. Key: sensor_id" },
      { table: "reading_raw", "one row is": "a message, resends too. Key: none, append only" },
      { table: "sensor_hour", "one row is": "a sensor's hour, summed up. Key: sensor_id, hour" },
      { table: "silent_sensor", "one row is": "a silent sensor. Key: sensor_id" },
    ]}
  />
);

const faults = (caption: string, rows: [string, string, string][]) => (
  <Rows caption={caption} rows={rows.map(([fault, notice, repair]) => ({ fault, "you notice": notice, "you repair": repair }))} />
);

export const LoadFaults = () =>
  faults("Delivery and loading faults", [
    ["Reconnect storm", "low coverage after sensors return: unpaced backlog was discarded", "ship paced sending; unacknowledged readings come again, counted once; the rest stays a gap"],
    ["Rule write fails", "objects in the error bucket; coverage drops everywhere", "fix the cause, then replay the bucket within three weeks"],
    ["History task stops", "age of the last successful run", "resume; for a stale stream or too big a backlog, see below"],
  ]);

export const SensorFaults = () =>
  faults("Sensor and site faults", [
    ["Clock far ahead", "clock-fault count for one sensor", "fix the clock; wrong stamps stay refused, so coverage stays low"],
    ["Dead probe", "the silent list", "replace it; the hours stay visibly empty"],
    ["Warm while offline", "a daily check: late readings above the limit", "open a food safety review"],
  ]);

export const Rates = () => (
  <Rows
    stack={false}
    caption="Estimated, assuming 100,000 sensors, one 200 byte reading each 10 seconds"
    rows={[
      { quantity: "Readings a second", value: count(SIZES.perSecond) },
      { quantity: "Data a second", value: unit(SIZES.bytesPerSecond, MB, "MB") },
      { quantity: "Readings a day", value: count(SIZES.perDay) },
      { quantity: "Data a day", value: unit(SIZES.bytesPerDay, GB, "GB") },
    ]}
  />
);

export const Kept = () => (
  <Rows
    stack={false}
    caption="Estimated storage, before compression and headroom"
    rows={[
      { kept: "Raw, 90 days", size: unit(SIZES.raw90, TB, "TB") },
      { kept: "Kafka, 7 days, 3 copies", size: unit(SIZES.kafka7x3, TB, "TB") },
      { kept: "Hourly rows a day", size: count(SIZES.hourlyRows) },
    ]}
  />
);

export const TenTimes = () => (
  <Rows
    stack={false}
    caption="Estimated, today and with 10 times the sensors"
    rows={[
      { quantity: "Publishes/s", today: count(SIZES.perSecond), "10 times": count(SIZES.perSecond * 10) },
      { quantity: "Connections", today: count(100_000), "10 times": count(1_000_000) },
      { quantity: "Hour reads", today: count(SIZES.lateHour), "10 times": count(SIZES.lateHour * 10) },
      { quantity: "New, 5 min", today: count(SIZES.fiveMinutes), "10 times": count(SIZES.fiveMinutes * 10) },
      { quantity: "Consumers", today: count(SIZES.consumers), "10 times": count(SIZES.consumers * 10) },
    ]}
  />
);

export const OutageReplay = () => (
  <Rows
    caption="Estimated, 5,000 sensors back after an hour offline"
    rows={[
      { quantity: "Backlog readings", value: count(SIZES.backlog) },
      { quantity: "Drain at 1 a second", value: `${count(SIZES.drainSeconds)} seconds` },
      { quantity: "Publishes a second", value: count(SIZES.duringReplay) },
      { quantity: "Unpaced attempts", value: count(SIZES.unpaced) },
    ]}
  />
);
