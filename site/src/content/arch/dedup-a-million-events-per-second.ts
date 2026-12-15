import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "dedup-a-million-events-per-second",
  workflow: [
    { icon: "api", title: "Keep one event ID across retries" },
    { icon: "kafka", title: "Route deliveries by event ID" },
    { icon: "flink", title: "Suppress recent retries" },
    { icon: "database", title: "Insert by event ID" },
    { icon: "job", title: "Reconcile from raw deliveries" },
  ],
  scale: "When consumers can wait for a batch, merge raw deliveries by ID in the lake and skip the streaming state.",
  endsOnNodes: true,
  tiers: [
    { label: "Ingest", nodes: ["collector", "log"] },
    { label: "Process", nodes: ["dedup", "rawwriter"] },
    { label: "Raw storage", nodes: ["raw"] },
    { label: "Publish", nodes: ["ledger", "repair"] },
  ],
  nodes: [
    { id: "collector", icon: "api", name: "Collector API", role: "Validate event identity", job: "Validate the event ID and preserve it across retries. A conflicting payload for the same ID needs investigation.", at: [0, 0], cards: ["kafka--producer-app-resends-not-deduplicated"] },
    { id: "log", icon: "kafka", name: "Kafka arrivals", role: "Partition by event ID", job: "Keep deliveries available for consumers and recovery. Each key goes to the same partition under the chosen stable partitioning scheme.", at: [0, 1], cards: ["kafka--same-key-same-partition"] },
    { id: "dedup", icon: "flink", name: "Flink dedup job", role: "Exact state with TTL", job: "Drop hits within the one-hour processing-time TTL. Keep state in RocksDB and take incremental checkpoints of the state and input positions.", at: [1, 0], cards: ["flink--dedup-ttl-processing-time", "flink--dedup-checkpoint-restore"] },
    { id: "rawwriter", icon: "job", name: "Raw delivery writer", role: "Archive before filtering", job: "Read Kafka independently of the stream filter and append the deliveries to the raw table.", at: [1, 1], cards: ["iceberg--operation-append"] },
    { id: "raw", icon: "iceberg", name: "Raw delivery table", role: "Keep every delivery", job: "Append deliveries before stream filtering so a repair can recover any event in the replay horizon.", at: [2, 1], cards: ["iceberg--operation-append"] },
    { id: "ledger", icon: "database", name: "Canonical event table", role: "Insert once per ID", job: "Shard by event ID, partition by the creation date stamped with it, and use an atomic keyed write. Derive counts from accepted rows or write the count effect in the same commit.", at: [3, 0], cards: ["postgres--on-conflict-do-nothing", "postgres--unique-on-partitioned-table", "postgres--pg19-drop-partition-faster"] },
    { id: "repair", icon: "job", name: "Reconciliation job", role: "Replay by event ID", job: "Read a fixed raw snapshot. Submit missing IDs to the canonical writer and send payload conflicts for review.", at: [3, 1], cards: ["iceberg--readers-consistent-snapshot"] },
  ],
  edges: [
    { from: "collector", to: "log", kind: "data" },
    { from: "log", to: "dedup", kind: "data" },
    { from: "log", to: "rawwriter", kind: "data" },
    { from: "rawwriter", to: "raw", kind: "data" },
    { from: "dedup", to: "ledger", kind: "data" },
    { from: "raw", to: "repair", kind: "data" },
    { from: "repair", to: "ledger", kind: "data" },
  ],
};

export default topic;
