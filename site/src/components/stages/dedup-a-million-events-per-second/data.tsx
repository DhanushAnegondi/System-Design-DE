import { CodeCard, Rows } from "@/components/page/data-blocks";
import code from "@/generated/patterns/g21-code.json";
import { atPeak, capture, count, gb, mb, percent } from "./rules";

const { bloom, sizing } = capture;
const oneHour = sizing.windows[0];

export function StateBudget() {
  return (
    <Rows caption={`State at peak, IDs spread evenly, max parallelism ${sizing.key_groups[1].max_parallelism}, decimal units`} rows={[
      { Budget: "IDs only, 16 B/key", "1 hour": gb(oneHour.id_bytes), "24 hours": gb(sizing.windows[1].id_bytes) },
      { Budget: "RocksDB, assume 32 B/key", "1 hour": gb(oneHour.rocks_bytes), "24 hours": gb(sizing.windows[1].rocks_bytes) },
      { Budget: "Heap, assume 100 B/key", "1 hour": gb(oneHour.heap_bytes), "24 hours": gb(sizing.windows[1].heap_bytes) },
      { Budget: "RocksDB per partition", "1 hour": gb(oneHour.rocks_bytes_per_partition), "24 hours": gb(sizing.windows[1].rocks_bytes_per_partition) },
      { Budget: "RocksDB per task", "1 hour": gb(oneHour.rocks_bytes_per_task), "24 hours": gb(sizing.windows[1].rocks_bytes_per_task) },
    ]} />
  );
}

export function KeyGroups() {
  return (
    <Rows caption={`One hour of state on ${sizing.tasks} tasks, IDs spread evenly across key groups`} rows={sizing.key_groups.map((row, i) => ({
      "Max parallelism": `${count(row.max_parallelism)} · ${i ? "set" : "unset"}`,
      "Groups per task": row.tasks_with_most === sizing.tasks
        ? `${row.most_groups} on all ${sizing.tasks}`
        : `${row.most_groups} on ${row.tasks_with_most}, ${row.fewest_groups} on ${sizing.tasks - row.tasks_with_most}`,
      "Busiest task": `${count(row.busiest_deliveries_per_second)}/s, ${(row.busiest_rocks_bytes / 1e9).toFixed(2)} GB`,
    }))} />
  );
}

export function Outcomes() {
  return (
    <Rows caption={`${count(capture.events)} deliveries at ${capture.rate}/s, including ${count(capture.duplicates)} repeats`} rows={[
      ...capture.exact.map((row, i) => ({
        Policy: ["Exact · 5 min", "Exact · 1 h", "Exact · 2 h"][i],
        "Caught / missed": `${count(row.caught)} / ${count(row.missed)}`,
        "New dropped": count(row.false_drops),
        "Peak state": mb(row.packed_bytes),
      })),
      {
        Policy: "Bloom · hourly reset",
        "Caught / missed": `${count(bloom.caught)} / ${count(bloom.missed)}`,
        "New dropped": count(bloom.false_drops),
        "Peak state": mb(bloom.payload_bytes),
      },
      {
        Policy: "Lake key merge",
        "Caught / missed": `${count(capture.lake.duplicate_rows_removed)} / 0`,
        "New dropped": "0",
        "Peak state": "ID index",
      },
    ]} />
  );
}

export function BloomRates() {
  return (
    <p>
      Over the three hours, the filter drops {count(bloom.false_drops)} of {count(capture.originals)} first deliveries ({percent(bloom.false_drops, capture.originals)}). At the end of the first hour, {count(bloom.probe_hits)} out of {count(bloom.probe_count)} known-absent IDs return positive ({percent(bloom.probe_hits, bloom.probe_count)}). The filter held {count(bloom.probe_inserted)} IDs at that point, under its capacity of {count(bloom.capacity)}. The formula predicts {(100 * bloom.probe_expected_rate).toFixed(5)}% there.
    </p>
  );
}

export function FilterValue() {
  const arriving = atPeak(capture.duplicates);
  const stopped = arriving - atPeak(capture.exact[1].missed);
  return (
    <p>
      At 1M/s the one-hour filter stops about {count(stopped)} of the {count(arriving)} repeats/s before the ledger. That is under 2% of arrivals, bought with {gb(oneHour.rocks_bytes)} of checkpointed state. Keep it when those writes are costly or a consumer reads the stream directly. If every result comes from the ledger, the keyed write alone gives the same counts.
    </p>
  );
}

export function PeakOutcomes() {
  const [short, hour, long] = capture.exact;
  return (
    <Rows caption="Per-second extrapolation with the same retry ages and scaled Bloom capacity" rows={[
      { Policy: "Exact · 5 min", "Repeats to sink/s": count(atPeak(short.missed)), "New dropped/s": "0" },
      { Policy: "Exact · 1 h", "Repeats to sink/s": count(atPeak(hour.missed)), "New dropped/s": "0" },
      { Policy: "Exact · 2 h", "Repeats to sink/s": count(atPeak(long.missed)), "New dropped/s": "0" },
      { Policy: "Bloom · hourly reset", "Repeats to sink/s": count(atPeak(bloom.missed)), "New dropped/s": count(atPeak(bloom.false_drops)) },
    ]} />
  );
}

export function ExactCode() {
  return <CodeCard lang="python" caption="Record the admission time and leave it alone on a hit (a model of Flink’s TTL)">{code.code}</CodeCard>;
}
