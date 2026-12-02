// D7 production board. Our design from content/claims/d7.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "streaming-monitoring",
  workflow: [
    { icon: "kafka", title: "Read the lag" },
    { icon: "flink", title: "Check delay and state" },
    { icon: "store", title: "Check checkpoints" },
    { icon: "alert", title: "Page on silence" },
  ],
  scale: "A small setup can be one job, the group tool run by hand and one alarm on missing samples.",
  endsOnNodes: true,
  tiers: [
    // The order of the tiers, and of the edges, is what routes with no crossing on both widths.
    { label: "Source", nodes: ["app"] },
    { label: "Kafka", nodes: ["topic"] },
    { label: "Processing", nodes: ["job"] },
    { label: "Storage", nodes: ["counts", "files"] },
    // Two nodes under "Watch" put its title between the two arrows that enter it, so no arrow ends on the title.
    { label: "Watch", nodes: ["exporter", "metrics"] },
    { label: "On-call", nodes: ["alarms"] },
  ],
  nodes: [
    { id: "app", icon: "device", name: "Ride app", role: "ride ended", job: "Writes each finished ride to the topic.", at: [0, 1], cards: ["kafka--producers-publish-events"] },
    { id: "topic", icon: "kafka", name: "Ride topic", role: "ride-ended", job: "Holds the rides. Its retention is how soon a lagging job must read them.", at: [1, 1], cards: ["kafka--retention-is-a-read-deadline"] },
    { id: "job", icon: "flink", name: "Flink job", role: "reports metrics", job: "Reads the topic and counts rides per station. Reports pending records, watermark lag, busy time and checkpoint counts to the metric store.", at: [2, 1], cards: ["flink--source-pending-records", "flink--source-watermark-lag", "flink--metric-failed-checkpoints"] },
    { id: "counts", icon: "postgres", name: "Counts table", role: "PostgreSQL", job: "One row per station, for the live map. With the station as primary key, the job's JDBC sink updates the row in place.", at: [3, 1], cards: ["flink--jdbc-upsert-with-primary-key"] },
    { id: "files", icon: "store", name: "Checkpoint files", role: "object store", job: "Durable copies of the job's state. Their size and the time they take to write are read from the job.", at: [3, 0], cards: ["flink--checkpoint-full-size"] },
    { id: "exporter", icon: "job", name: "Lag exporter job", role: "committed offsets", job: "Reads each consumer group's committed offsets from Kafka and writes the lag to the metric store, even when the job is down.", at: [1, 2], cards: ["kafka--consumer-groups-tool-shows-lag"] },
    { id: "metrics", icon: "database", name: "Metric store", role: "samples", job: "Keeps every sample with its time, so a missing sample can be told from a zero.", at: [2, 2], cards: ["aws--alarm-missing-data-default"] },
    { id: "alarms", icon: "alert", name: "Alarm service", role: "pages on-call", job: "Reads the metric store. Alarms on missing samples, on time since the last completed checkpoint and on restarts page a person.", at: [3, 2], cards: ["aws--alarm-missing-data-breaching"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "job", to: "files", kind: "data" },
    { from: "topic", to: "exporter", kind: "control" },
    { from: "app", to: "topic", kind: "data" },
    { from: "job", to: "metrics", kind: "control" },
    { from: "topic", to: "job", kind: "data" },
    { from: "exporter", to: "metrics", kind: "control" },
    { from: "job", to: "counts", kind: "data" },
    { from: "metrics", to: "alarms", kind: "control" },
  ],
};

export default topic;
