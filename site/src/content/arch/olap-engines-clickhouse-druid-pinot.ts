// A8 production board. Our design from content/claims/a8.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "olap-engines-clickhouse-druid-pinot",
  workflow: [
    { icon: "web", title: "The rider app emits ride events to Kafka" },
    { icon: "service", title: "A loader inserts one batch every 5 seconds" },
    { icon: "database", title: "ClickHouse writes a sorted part, and a view updates the hourly rollup" },
    { icon: "api", title: "The portal API reads the rollup, and raw rows for drill-down" },
  ],
  scale: "A small setup needs less: with tens of readers and minutes of lag, the warehouse already in place answers. Add an OLAP engine when hundreds of users a second slice fresh events.",
  endsOnNodes: true,
  tiers: [
    { label: "App", nodes: ["app"] },
    { label: "Stream", nodes: ["topic", "loader"] },
    { label: "ClickHouse", nodes: ["raw", "rollup", "status"] },
    { label: "Serve", nodes: ["api", "portal"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Rider app", role: "emits ride events", job: "Sends a ride-start and a ride-end event to the topic. It writes no table.", at: [0, 1], cards: ["kafka--events-decoupled-durable-replay"] },
    { id: "topic", icon: "kafka", name: "Kafka ride-events", role: "ordered per partition", job: "Keeps ride events, in order within each partition, so the loader can read again from its last committed offsets.", at: [1, 1], cards: ["kafka--events-decoupled-durable-replay", "kafka--partition-read-order"] },
    { id: "loader", icon: "service", name: "Batch insert job", role: "one insert every 5 s", job: "Reads the topic and cuts a batch every 5 seconds, its offset ranges recorded first and sent as the deduplication token, so a retry is dropped. Every replicated table, the rollup too, drops a repeated block. Commits offsets after the insert returns.", at: [2, 1], cards: ["clickhouse--batch-1000-to-100000", "clickhouse--dedup-needs-destination-log", "clickhouse--replicated-inserts-idempotent"] },
    { id: "raw", icon: "database", name: "ride_events table", role: "ReplicatedMergeTree, raw", job: "Every ride start on two replicas, partitioned by day, sorted by station, then time, with a projection sorted by rider. Kept 400 days by TTL with ttl_only_drop_parts, so whole days drop. Answers drill-down and any slice the rollup lacks.", at: [3, 1], cards: ["clickhouse--insert-makes-sorted-part", "clickhouse--replicated-keeper", "clickhouse--projection-chosen-automatically", "clickhouse--ttl-only-drop-parts"] },
    { id: "rollup", icon: "database", name: "rides_by_hour table", role: "replicated rollup by a view", job: "ReplicatedAggregatingMergeTree, written by a materialized view that runs inside each insert into ride_events, on the replica that took it; replication copies its parts to the others. Rides and a riders state per station and hour, partitioned by day, kept 400 days. Read with countMerge and uniqMerge.", at: [3, 0], cards: ["clickhouse--mv-insert-trigger", "clickhouse--replication-per-table", "clickhouse--aggregating-one-row-per-key"] },
    { id: "status", icon: "database", name: "ride_status table", role: "replicated, latest per ride", job: "ReplicatedReplacingMergeTree, sorted by station, then ride, rows kept 400 days. Open rides read it with FINAL, because duplicates go only at a merge; if sharded, by ride_id, so a ride's versions share a shard.", at: [3, 2], cards: ["clickhouse--replication-per-table", "clickhouse--replacing-dedup-at-merge", "clickhouse--final-merges-at-query", "clickhouse--distributed-key-one-shard"] },
    { id: "api", icon: "api", name: "Portal API", role: "one query per chart", job: "Each operator's chart is a query filtered by their stations, which leads every sort key; rider filters use the projection. It alerts when a partition holds more than 300 active parts, well under the 1,000 where inserts slow.", at: [4, 1], cards: ["clickhouse--state-then-merge", "clickhouse--parts-to-delay-insert"] },
    { id: "portal", icon: "web", name: "Operator portal app", role: "600 to 24,000 stations", job: "Charts of rides and riders per station and hour, and open rides now.", at: [5, 1], cards: ["clickhouse--state-then-merge"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "topic", kind: "data", label: "emits" },
    { from: "topic", to: "loader", kind: "data", label: "reads" },
    { from: "loader", to: "raw", kind: "data", label: "inserts" },
    { from: "loader", to: "rollup", kind: "data", label: "view" },
    { from: "loader", to: "status", kind: "data" },
    { from: "raw", to: "api", kind: "data" },
    { from: "rollup", to: "api", kind: "data" },
    { from: "status", to: "api", kind: "data" },
    { from: "api", to: "portal", kind: "data", label: "serves" },
  ],
};

export default topic;
