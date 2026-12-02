// P26 production board. Our design from content/claims/p26.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "sorting-and-metadata-pruning",
  workflow: [
    { icon: "api", title: "Save a ride" },
    { icon: "job", title: "Sort and load" },
    { icon: "iceberg", title: "Re-sort old data" },
    { icon: "alert", title: "Watch files opened" },
  ],
  scale: "A small setup needs much less: PostgreSQL with an index on rider_id, and no lake layout to look after.",
  endsOnNodes: true,
  tiers: [
    { label: "Product", nodes: ["rider", "api", "db"] },
    // This order is the phone's left to right: the check line then leaves the lake without crossing the writes.
    { label: "Jobs", nodes: ["check", "load", "resort"] },
    { label: "Store", nodes: ["lake"] },
    { label: "Readers", nodes: ["engine", "support"] },
  ],
  nodes: [
    { id: "rider", icon: "web", name: "Rider app", role: "finished rides", job: "Sends each finished ride.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Ride API", role: "saves rides", job: "Writes the ride row to the app database.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "db", icon: "postgres", name: "App database", role: "ride rows", job: "Holds the rides the product works with.", at: [0, 2], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "resort", icon: "job", name: "Re-sort job", role: "one load", job: "Rewrites a range that has stopped changing, reading and committing through one load of the table.", at: [1, 1], cards: ["iceberg--commit-atomic-replace"] },
    { id: "load", icon: "job", name: "Load job", role: "sorts each write", job: "Reads new rides, sorts them, then writes new data files in one commit.", at: [1, 2], cards: ["iceberg--writers-sort-order-not-required"] },
    { id: "check", icon: "job", name: "Check job", role: "alerts", job: "Reads the file metadata and alerts when a filter opens more files, or the ride count drops.", at: [1, 3], cards: ["iceberg--data-file-column-stats"] },
    { id: "lake", icon: "iceberg", name: "Lake table", role: "bounds per file", job: "Data files, with the smallest and largest value of each column kept per file.", at: [2, 2], cards: ["iceberg--data-file-column-stats"] },
    { id: "engine", icon: "service", name: "Query engine", role: "query engine", job: "Reads the bounds first, then only the files that may match.", at: [3, 2], cards: ["iceberg--scan-skips-files-by-column-stats"] },
    { id: "support", icon: "web", name: "Support app", role: "one rider's trips", job: "Asks for one rider's trips and writes nothing.", at: [4, 2], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "rider", to: "api", label: "ride", kind: "data" },
    { from: "api", to: "db", label: "write", kind: "data" },
    { from: "db", to: "load", kind: "data" },
    { from: "load", to: "lake", kind: "data" },
    { from: "resort", to: "lake", kind: "data" },
    { from: "lake", to: "engine", kind: "data" },
    { from: "engine", to: "support", kind: "data" },
    { from: "lake", to: "check", kind: "control" },
  ],
};

export default topic;
