// F4 production board. Our design from content/claims/f4.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "realtime-analytics-serving",
  workflow: [
    { icon: "web", title: "The rider app emits a ride-start event" },
    { icon: "flink", title: "The stream job counts each minute and writes it every 10 seconds" },
    { icon: "dynamodb", title: "The serving table holds the recent minutes" },
    { icon: "iceberg", title: "The lake job commits closed minutes with the newest one" },
    { icon: "api", title: "The API reads the lake before the seam and the serving table from it" },
  ],
  scale: "With a few readers and a minute of lag, query the lake table from a warehouse and skip the stream job, the serving table and the seam.",
  endsOnNodes: true,
  tiers: [
    { label: "App", nodes: ["app"] },
    { label: "Log and files", nodes: ["topic", "rawwriter", "rawfiles"] },
    { label: "Jobs", nodes: ["streamjob", "lakejob"] },
    { label: "Tables", nodes: ["serving", "lake"] },
    { label: "Serve", nodes: ["api", "warehouse"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Rider app", role: "emits ride starts", job: "Emits one ride-start event to the topic when a ride starts. It writes no table.", at: [0, 1], cards: ["kafka--events-decoupled-durable-replay"] },
    { id: "topic", icon: "kafka", name: "Kafka ride-events topic", role: "ordered messages", job: "Holds each ride-start event in order. The stream job and the raw-file writer each read it.", at: [1, 0], cards: ["kafka--events-decoupled-durable-replay"] },
    { id: "rawwriter", icon: "service", name: "Raw file writer job", role: "ours, writes files", job: "Copies each event from the topic to raw files, rolled per partition. It is the only writer of the raw files.", at: [1, 1], cards: ["azure--kappa-mirror-long-term-storage"] },
    { id: "rawfiles", icon: "s3", name: "Raw ride files on S3", role: "history source", job: "Files of every event, rolled per Kafka partition. The lake job counts closed minutes from them.", at: [1, 2], cards: ["azure--kappa-mirror-long-term-storage", "azure--lambda-recompute-from-raw"] },
    { id: "streamjob", icon: "flink", name: "Flink stream job", role: "counts by minute", job: "Counts rides per station and minute by event time and writes each open minute every 10 seconds. The only writer of the serving table.", at: [2, 0], cards: ["flink--trigger-registers-timers", "flink--trigger-result-fire", "flink--late-elements-dropped-default"] },
    { id: "lakejob", icon: "spark", name: "Spark lake job", role: "counts from files", job: "Merges closed minutes from the raw files into the lake table, one run at a time. Each commit carries the newest closed minute.", at: [2, 2], cards: ["iceberg--spark-commit-metadata", "iceberg--snapshot-field-summary"] },
    { id: "serving", icon: "dynamodb", name: "DynamoDB serving table", role: "recent minutes", job: "One item per station and minute, replaced by each put. An item expires 180 minutes after its minute.", at: [3, 0], cards: ["aws--dynamodb-putitem-replaces", "aws--dynamodb-ttl-deletes-late"] },
    { id: "lake", icon: "iceberg", name: "Iceberg lake table", role: "history", job: "One row per station and minute, rewritten by the lake job. Each snapshot's summary holds the newest closed minute.", at: [3, 2], cards: ["iceberg--snapshot-field-summary", "iceberg--spark-commit-metadata"] },
    { id: "warehouse", icon: "snowflake", name: "Snowflake warehouse", role: "query engine", job: "A standard warehouse that reads the lake table at the pinned snapshot. It runs 8 statements at once by default and queues the rest.", at: [4, 2], cards: ["snowflake--iceberg-at-version-snapshot-id", "snowflake--max-concurrency-default-8"] },
    { id: "api", icon: "api", name: "Dashboard API", role: "joins at the seam", job: "Pins the newest indexed snapshot, reads its entry from the table metadata, loads lake minutes through the warehouse and the serving table from the seam. Writes neither.", at: [4, 1], cards: ["snowflake--iceberg-get-table-versions-indexed", "snowflake--iceberg-at-version-snapshot-id"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "topic", kind: "data", label: "emits" },
    { from: "topic", to: "rawwriter", kind: "data", label: "reads" },
    { from: "rawwriter", to: "rawfiles", kind: "data", label: "writes" },
    { from: "topic", to: "streamjob", kind: "data", label: "reads" },
    { from: "rawfiles", to: "lakejob", kind: "data", label: "reads" },
    { from: "streamjob", to: "serving", kind: "data", label: "writes" },
    { from: "lakejob", to: "lake", kind: "data", label: "writes" },
    { from: "serving", to: "api", kind: "data", label: "reads" },
    { from: "lake", to: "warehouse", kind: "data", label: "reads" },
    { from: "warehouse", to: "api", kind: "data", label: "reads" },
  ],
};

export default topic;
