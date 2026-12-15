import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "heavy-hitters-and-quantiles",
  workflow: [
    { icon: "kafka", title: "Read request events" },
    { icon: "job", title: "Summarize per partition" },
    { icon: "job", title: "Merge state" },
    { icon: "api", title: "Serve rankings and p99" },
  ],
  scale: "At low cardinality keep exact frequency counts. Sketch when per-key state no longer fits, and retain raw data for recounts.",
  endsOnNodes: true,
  tiers: [
    { label: "Input", nodes: ["events"] },
    { label: "Partitions", nodes: ["workers"] },
    { label: "Reduce", nodes: ["merge"] },
    { label: "Serving", nodes: ["metrics"] },
  ],
  nodes: [
    { id: "events", icon: "kafka", name: "Kafka topic", role: "tag and latency", job: "Each event has a stable event ID, event time, hashtag and duration.", cards: ["kafka--same-key-same-partition"], at: [0, 1] },
    { id: "workers", icon: "job", name: "Sketch job", role: "one summary per window", job: "Publish one versioned summary per partition and event-time minute. Include raw sample count and sketch settings.", cards: ["clickhouse--topk-filtered-space-saving", "clickhouse--quantiletdigest-order"], at: [1, 1] },
    { id: "merge", icon: "job", name: "Window merge", role: "combine partial summaries", job: "Read one revision per partition. Combine compatible summaries and compute the final rankings and quantiles.", cards: ["druid--topn-local-candidates", "druid--tdigest-quantile-compression"], at: [2, 1] },
    { id: "metrics", icon: "api", name: "Metrics API", role: "top keys and p99", job: "Serve rankings and latency with request volume and partition coverage. Include the SLO threshold count.", cards: ["prometheus--classic-histogram-linear-interpolation"], at: [3, 1] },
  ],
  edges: [
    { from: "events", to: "workers", kind: "data" },
    { from: "workers", to: "merge", kind: "data" },
    { from: "merge", to: "metrics", kind: "data" },
  ],
};

export default topic;
