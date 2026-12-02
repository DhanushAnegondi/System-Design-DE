// C3 production board. Our design from content/claims/c3.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "spark-structured-streaming",
  workflow: [
    { icon: "kafka", title: "Read new offsets" },
    { icon: "store", title: "Record the batch" },
    { icon: "spark", title: "Write once per id" },
    { icon: "alert", title: "Watch the distance" },
  ],
  scale: "A small team can often skip Kafka: the ride API (application programming interface) writes to PostgreSQL.",
  endsOnNodes: true,
  tiers: [
    // This order within each tier is what routes on a phone without a crossing.
    { label: "Source", nodes: ["topic", "api", "app"] },
    { label: "Processing", nodes: ["query", "checkpoint"] },
    { label: "Storage", nodes: ["errors", "db"] },
    { label: "Readers", nodes: ["report", "ops"] },
    { label: "Watch", nodes: ["monitor"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Rider app", role: "ride events", job: "Reports each ride event to the API.", at: [0, 1], cards: ["spark--ss-micro-batch-default"] },
    { id: "api", icon: "api", name: "Ride API", role: "makes event ids", job: "Gives each event one event_id, sends it to the topic, and keeps every event durably, longer than any outage plus its repair, so a gap can be reloaded.", at: [1, 1], cards: ["spark--ss-exactly-once-conditions"] },
    { id: "topic", icon: "kafka", name: "Rides topic", role: "2 partitions", job: "Holds the ride events, which can be read again until retention removes them.", at: [2, 1], cards: ["spark--ss-exactly-once-conditions"] },
    { id: "query", icon: "spark", name: "Streaming query job", role: "one copy", job: "Reads new offsets in micro-batches and hands each batch to our function. We deploy one copy per checkpoint.", at: [3, 1], cards: ["spark--ss-foreachbatch-batch-id"] },
    { id: "checkpoint", icon: "store", name: "Checkpoint storage", role: "saved progress", job: "Holds the offsets of each batch, on a file system compatible with Hadoop's. One per query.", at: [3, 0], cards: ["spark--ss-checkpoint-hdfs-path"] },
    { id: "errors", icon: "store", name: "Error log files", role: "outside the database", job: "Gets the offsets and error of a batch where every row is bad.", at: [4, 0], cards: ["spark--ss-foreachbatch-at-least-once"] },
    { id: "db", icon: "postgres", name: "Ride database", role: "PostgreSQL", job: "Holds staging tables, ride_events with one row per event_id, and rejected rows.", at: [4, 1], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "report", icon: "api", name: "Reporting API", role: "read only", job: "Reads ride events for the operations team.", at: [5, 1], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "ops", icon: "web", name: "Operations web app", role: "readers", job: "Shows today's rides.", at: [6, 1], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "monitor", icon: "alert", name: "Monitor job", role: "pages a person", job: "Compares the query's progress with the topic's latest offsets, checks the database, and pages a person.", at: [3, 2], cards: ["spark--ss-kafka-source-no-commit"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "api", kind: "data" },
    { from: "api", to: "topic", kind: "data" },
    { from: "topic", to: "query", kind: "data" },
    { from: "query", to: "checkpoint", kind: "control" },
    { from: "query", to: "db", kind: "data" },
    { from: "query", to: "errors", kind: "control" },
    { from: "db", to: "report", kind: "data" },
    { from: "report", to: "ops", kind: "data" },
    { from: "query", to: "monitor", kind: "control" },
    { from: "topic", to: "monitor", kind: "control" },
    { from: "db", to: "monitor", kind: "control" },
  ],
};

export default topic;
