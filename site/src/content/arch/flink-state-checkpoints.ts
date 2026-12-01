// C5 production board. Our design from content/claims/c5.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "flink-state-checkpoints",
  workflow: [
    { icon: "kafka", title: "Read the rides" },
    { icon: "flink", title: "Count in state" },
    { icon: "store", title: "Save checkpoints" },
    { icon: "postgres", title: "Upsert the counts" },
  ],
  scale: "A small setup can be one job, a durable bucket for checkpoints and one database.",
  endsOnNodes: true,
  tiers: [
    // This order of the tiers, and of the edges, is what routes with no crossing on both widths.
    { label: "Apps", nodes: ["docks", "api"] },
    { label: "Kafka", nodes: ["topic"] },
    { label: "Watch", nodes: ["monitor"] },
    { label: "Processing", nodes: ["flink", "jm"] },
    { label: "Serving", nodes: ["db", "dash", "web"] },
    { label: "Durable storage", nodes: ["files"] },
  ],
  nodes: [
    { id: "docks", icon: "device", name: "Dock app", role: "ride ended", job: "Reports each ride that ends at a station.", at: [0, 1], cards: ["flink--exactly-once-means-state-effect"] },
    { id: "api", icon: "api", name: "Ingest API", role: "event id", job: "Writes each ride, with its event id, to the topic.", at: [1, 1], cards: ["flink--exactly-once-means-state-effect"] },
    { id: "topic", icon: "kafka", name: "Ride topic", role: "ride-ended", job: "Keeps the rides so the job can rewind and read them again. Keep them well beyond the worst outage.", at: [2, 1], cards: ["flink--source-must-rewind"] },
    { id: "monitor", icon: "alert", name: "Monitor job", role: "pages a person", job: "Watches failed checkpoints, their duration, restarts and lag on the topic.", at: [2, 2], cards: ["flink--metric-failed-checkpoints"] },
    { id: "flink", icon: "flink", name: "Flink job", role: "local state", job: "Counts rides per station, upserts the counts and writes checkpoint files. After a failure it restores them and reads again.", at: [3, 1], cards: ["flink--recovery-restores-and-replays"] },
    { id: "jm", icon: "flink", name: "JobManager service", role: "coordinates", job: "Records each completed checkpoint, once all sinks have acknowledged it.", at: [3, 0], cards: ["flink--checkpoint-complete-when-sinks-ack"] },
    { id: "files", icon: "store", name: "Checkpoint files", role: "object store", job: "Durable copies of checkpoints and savepoints, kept off the job's machines.", at: [4, 0], cards: ["flink--checkpointing-dir-option"] },
    { id: "db", icon: "postgres", name: "Counts table", role: "PostgreSQL", job: "One row per station, keyed by station, so writing the same count again does not add a row.", at: [4, 1], cards: ["flink--jdbc-upsert-with-primary-key"] },
    { id: "dash", icon: "api", name: "Dashboard API", role: "reads counts", job: "Reads the counts table for the live board.", at: [5, 1], cards: ["flink--jdbc-upsert-with-primary-key"] },
    { id: "web", icon: "web", name: "Web app", role: "live board", job: "Shows rides per station, from the dashboard API.", at: [6, 1], cards: ["flink--jdbc-upsert-with-primary-key"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "flink", to: "files", kind: "data" },
    { from: "topic", to: "monitor", kind: "control" },
    { from: "docks", to: "api", kind: "data" },
    { from: "flink", to: "jm", kind: "control" },
    { from: "topic", to: "flink", kind: "data" },
    { from: "db", to: "dash", kind: "data" },
    { from: "flink", to: "monitor", kind: "control" },
    { from: "flink", to: "db", kind: "data" },
    { from: "dash", to: "web", kind: "data" },
    { from: "api", to: "topic", kind: "data" },
  ],
};

export default topic;
