// A7 production board: Spark with Delta Lake. Our design from content/claims/a7.md; the flow is not run.
import type { ArchNode, TopicArch } from "./types";

const topic: TopicArch = {
  slug: "small-files-and-compaction",
  workflow: [
    { icon: "job", title: "Write a minute of rides" },
    { icon: "job", title: "Count files per day" },
    { icon: "job", title: "Compact closed days" },
    { icon: "alert", title: "Alert on rising counts" },
  ],
  scale: "A small setup needs much less: the writer's own auto compaction and one daily cleanup job.",
  endsOnNodes: true,
  tiers: [
    { label: "Ingest", nodes: ["api", "stream", "ingest"] },
    { label: "Table", nodes: ["maintain", "files", "log"] },
    { label: "Readers", nodes: ["web", "engine", "dash"] },
    { label: "Health", nodes: ["health", "alerts"] },
  ],
  nodes: [
    { id: "api", icon: "api", name: "Ride API", role: "finished rides", job: "Sends each finished ride to Kafka.", at: [0, 0], cards: ["iceberg--streaming-makes-small-files"] },
    { id: "stream", icon: "kafka", name: "Kafka", role: "ride events", job: "Carries the rides to the ingestion job.", at: [0, 1], cards: ["iceberg--streaming-makes-small-files"] },
    { id: "ingest", icon: "spark", name: "Ingestion job", role: "Spark, appends", job: "Reads rides, writes data files, then commits the file actions to the Delta log.", at: [0, 2], cards: ["delta--many-small-files-hurt"] },
    { id: "files", icon: "store", name: "Object storage", role: "data files", job: "Holds the data files, live ones and old ones.", at: [2, 0], cards: ["delta--vacuum-default-retention"] },
    { id: "maintain", icon: "job", name: "Maintenance job", role: "OPTIMIZE, VACUUM", job: "Reads the Delta log and the current files, writes compacted files and commits them; later VACUUM deletes old files. Records file counts and the outcome. On S3, a second Spark driver beside the ingestion job needs Delta's multi-cluster setup; otherwise run upkeep from the same driver.", at: [2, 1], cards: ["delta--optimize-coalesces-small-files", "delta--s3-single-driver-writes", "delta--s3-multi-driver-data-loss"] },
    { id: "log", icon: "delta", name: "Delta log files", role: "file actions", job: "The Delta transaction log: records which files each version of the table reads.", at: [2, 2], cards: ["delta--snapshot-serial-history", "delta--writer-two-phases"] },
    { id: "health", icon: "postgres", name: "Health table", role: "PostgreSQL", job: "Holds file count and bytes per day, and each job's outcome.", at: [1, 1], cards: ["iceberg--files-table-shows-sizes"] },
    { id: "alerts", icon: "alert", name: "Alerting", role: "rising, failed", job: "Reads the health table and raises an alert on a rising file count or a failed run.", at: [1, 2], cards: ["iceberg--files-table-shows-sizes"] },
    { id: "engine", icon: "service", name: "Query engine", role: "query engine", job: "Reads the log to choose a version, then reads that version's files.", at: [3, 2], cards: ["delta--optimize-readers-not-interrupted"] },
    { id: "dash", icon: "api", name: "Dashboard API", role: "cached totals", job: "Serves ride totals from its cache, and asks the query engine on a miss.", at: [3, 1], cards: ["delta--many-small-files-hurt"] },
    { id: "web", icon: "web", name: "Web app", role: "ride totals", job: "Shows the totals and writes nothing.", at: [4, 1], cards: ["delta--many-small-files-hurt"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "log", to: "maintain", kind: "control" },
    { from: "maintain", to: "health", kind: "control" },
    { from: "dash", to: "web", kind: "data" },
    { from: "ingest", to: "log", kind: "control" },
    { from: "engine", to: "dash", kind: "data" },
    { from: "ingest", to: "files", kind: "data" },
    { from: "stream", to: "ingest", kind: "data" },
    { from: "maintain", to: "log", kind: "control" },
    { from: "api", to: "stream", kind: "data" },
    { from: "maintain", to: "files", kind: "data" },
    { from: "log", to: "engine", kind: "control" },
    { from: "health", to: "alerts", kind: "data" },
    { from: "files", to: "maintain", kind: "data" },
  ],
};

const part = (id: string, at: ArchNode["at"]): ArchNode => ({ ...topic.nodes.find((n) => n.id === id)!, at });

/**
 * How a reader reads the table, as the deck's second board. Not in the index. The engine's read of the data files is
 * drawn only here: with it the production board crosses log>maintain and files>engine at 390 px, and no order of its
 * tiers or nodes removes that crossing (results/open-fixes/item3/narrow-all.ts, narrow-moves.ts).
 */
export const readBoard: TopicArch = {
  ...topic,
  slug: "small-files-and-compaction-reads",
  scale: undefined,
  tiers: [
    { label: "Table", nodes: ["files", "log"] },
    { label: "Readers", nodes: ["engine"] },
  ],
  nodes: [part("files", [0, 0]), part("log", [0, 1]), part("engine", [1, 1])],
  edges: [
    { from: "log", to: "engine", kind: "control" },
    { from: "files", to: "engine", kind: "data" },
  ],
};

export default topic;
