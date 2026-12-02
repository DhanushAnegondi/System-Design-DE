// A5 production board. Our design from content/claims/a5.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "table-formats-compared",
  workflow: [
    { icon: "database", title: "Save a refund" },
    { icon: "job", title: "Write and commit" },
    { icon: "store", title: "Name the current table" },
    { icon: "job", title: "Read changed rides" },
  ],
  scale: "A small setup needs less: one writer job that also runs the upkeep, one format, and a failure alert on that job.",
  endsOnNodes: true,
  tiers: [
    { label: "App", nodes: ["api", "db", "feed"] },
    { label: "Writer", nodes: ["writer"] },
    { label: "Table", nodes: ["table"] },
    { label: "Readers", nodes: ["billing", "query"] },
    { label: "Results", nodes: ["billdb", "report"] },
    { label: "Watch", nodes: ["monitor"] },
  ],
  nodes: [
    { id: "api", icon: "api", name: "Ride API", role: "rides, refunds", job: "Receives rides and refunds and saves them.", at: [0, 2], cards: ["hudi--upsert-uses-index"] },
    { id: "db", icon: "database", name: "App database", role: "source of truth", job: "Holds the current rides and records each change.", at: [0, 1], cards: ["hudi--mor-cdc-fit"] },
    { id: "feed", icon: "service", name: "Change publisher", role: "ride changes", job: "Publishes the database's changes.", at: [0, 0], cards: ["hudi--mor-cdc-fit"] },
    { id: "writer", icon: "job", name: "Writer job", role: "write, upkeep", job: "Writes files, commits, and runs compaction and cleanup.", at: [1, 0], cards: ["hudi--compaction-mor-only", "hudi--clean-automatic-default"] },
    { id: "table", icon: "store", name: "Ride table", role: "files, metadata", job: "Data files and metadata in object storage.", at: [2, 0], cards: ["delta--uniform-three-formats-parquet", "iceberg--catalog-tracks-current-metadata"] },
    { id: "billing", icon: "job", name: "Billing job", role: "hourly", job: "Loads its place, then saves amounts owed and the new place together.", at: [3, 0], cards: ["hudi--incremental-latest-per-key"] },
    { id: "billdb", icon: "database", name: "Billing database", role: "amounts, place", job: "One amount owed per ride and revision, and billing's saved place.", at: [4, 0], cards: ["hudi--incremental-latest-per-key"] },
    { id: "query", icon: "service", name: "Query service", role: "analysts", job: "Reads metadata, then data files.", at: [3, 1], cards: ["delta--spark-and-engine-connectors"] },
    { id: "report", icon: "api", name: "Report API", role: "fare reports", job: "Returns query results.", at: [4, 1], cards: ["delta--spark-and-engine-connectors"] },
    { id: "monitor", icon: "alert", name: "Monitor job", role: "alerts", job: "Warns when billing's place nears the oldest kept.", at: [4, 2], cards: ["hudi--retention-limits-incremental"] },
  ],
  edges: [
    { from: "api", to: "db", kind: "data" },
    { from: "db", to: "feed", kind: "data" },
    { from: "feed", to: "writer", kind: "data" },
    { from: "writer", to: "table", label: "commit", kind: "data" },
    { from: "table", to: "billing", kind: "data" },
    { from: "billing", to: "billdb", kind: "data" },
    { from: "table", to: "query", kind: "data" },
    { from: "query", to: "report", kind: "data" },
    { from: "table", to: "monitor", kind: "control" },
    { from: "billdb", to: "monitor", kind: "control" },
  ],
};

export default topic;
