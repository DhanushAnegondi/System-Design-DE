// A1 production board. Our design from content/claims/a1.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "parquet-inside",
  workflow: [
    { icon: "api", title: "Save a ride" },
    { icon: "job", title: "Write Parquet files" },
    { icon: "job", title: "Sort and compact" },
    { icon: "alert", title: "Watch the footers" },
  ],
  scale: "A small setup needs much less: one scheduled script that writes one sorted file a day.",
  endsOnNodes: true,
  tiers: [
    { label: "Product", nodes: ["db", "api"] },
    { label: "Stream", nodes: ["relay", "stream"] },
    { label: "Readers", nodes: ["finance", "engine"] },
    { label: "Table", nodes: ["files", "compact", "catalog"] },
    { label: "Jobs", nodes: ["check", "convert"] },
  ],
  nodes: [
    { id: "api", icon: "api", name: "Ride API", role: "saves rides", job: "Writes the ride and an outbox record to the app database.", at: [0, 1], cards: ["parquet--row-group-column-chunk"] },
    { id: "db", icon: "database", name: "App database", role: "ride, outbox", job: "Holds the rides and the outbox records waiting to be sent.", at: [0, 2], cards: ["parquet--row-group-column-chunk"] },
    { id: "relay", icon: "job", name: "Outbox relay", role: "publishes", job: "Reads outbox records and publishes them to the event stream.", at: [1, 2], cards: ["parquet--row-group-column-chunk"] },
    { id: "stream", icon: "queue", name: "Event topic", role: "ride events", job: "Carries the ride events to the convert job.", at: [1, 1], cards: ["parquet--row-group-column-chunk"] },
    { id: "convert", icon: "job", name: "Convert job", role: "new files", job: "Reads the stream, writes new Parquet files, then commits their names to the table catalog.", at: [2, 1], cards: ["parquet--metadata-after-data"] },
    { id: "compact", icon: "job", name: "Compaction job", role: "reads, sorts", job: "Reads the current files the table catalog lists, writes larger sorted files, then commits them to the catalog.", at: [3, 1], cards: ["parquet--large-row-groups-recommended"] },
    { id: "check", icon: "job", name: "Check job", role: "alerts", job: "Reads the footers and alerts monitoring on tiny groups, missing statistics or a file that will not open.", at: [2, 0], cards: ["parquet--column-chunk-statistics"] },
    { id: "files", icon: "store", name: "Object storage", role: "Parquet files", job: "Holds the Parquet files.", at: [3, 0], cards: ["parquet--footer-length-magic"] },
    { id: "catalog", icon: "service", name: "Table catalog", role: "file list", job: "Records which files make up the table.", at: [3, 2], cards: ["parquet--metadata-holds-chunk-locations"] },
    { id: "engine", icon: "service", name: "Query engine", role: "query engine", job: "Reads the catalog, then the footers and the column chunks it needs.", at: [4, 1], cards: ["parquet--readers-read-metadata-first"] },
    { id: "finance", icon: "web", name: "Finance app", role: "fare report", job: "Reads query results and writes nothing.", at: [4, 2], cards: ["parquet--readers-read-metadata-first"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "stream", to: "convert", kind: "data" },
    { from: "convert", to: "catalog", kind: "control" },
    { from: "relay", to: "stream", kind: "data" },
    { from: "api", to: "db", label: "write", kind: "data" },
    { from: "compact", to: "catalog", kind: "control" },
    { from: "db", to: "relay", kind: "data" },
    { from: "engine", to: "finance", kind: "data" },
    { from: "files", to: "compact", kind: "data" },
    { from: "catalog", to: "engine", kind: "control" },
    { from: "convert", to: "files", kind: "data" },
    { from: "catalog", to: "compact", kind: "control" },
    { from: "files", to: "engine", kind: "data" },
    { from: "files", to: "check", kind: "control" },
    { from: "compact", to: "files", kind: "data" },
  ],
};

export default topic;
