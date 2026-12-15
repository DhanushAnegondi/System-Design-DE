// P25 production board. Our design from content/claims/p25.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "partitioning-and-bucketing",
  workflow: [
    { icon: "api", title: "Write a ride" },
    { icon: "postgres", title: "Split by day" },
    { icon: "job", title: "Export a day" },
    { icon: "alert", title: "Check the parts" },
  ],
  scale: "A small setup needs less: one PostgreSQL database and an index for each common read. Partition when the table would outgrow the server's memory (PostgreSQL's rule of thumb) or when old days must be dropped whole.",
  endsOnNodes: true,
  tiers: [
    { label: "Product", nodes: ["rider", "api"] },
    { label: "Jobs", nodes: ["compact", "export", "partitions"] },
    { label: "Stores", nodes: ["lake", "db"] },
    { label: "Readers", nodes: ["engine", "dash", "check"] },
  ],
  nodes: [
    { id: "rider", icon: "web", name: "Rider app", role: "finished rides", job: "Sends each finished ride and shows the rider their history.", at: [0, 0], cards: ["postgres--pg16-insert-routed"] },
    { id: "api", icon: "api", name: "Ride API", role: "one transaction", job: "Writes the key, the ride row and the route row together, and reads a rider's history.", at: [0, 1], cards: ["postgres--pg16-transaction-bundles-steps"] },
    { id: "db", icon: "postgres", name: "App database", role: "split by day", job: "Rides partitioned by day, beside unpartitioned tables: ride keys, ride_route and the retention cutoff.", at: [2, 1], cards: ["postgres--pg16-partitioning-definition"] },
    { id: "partitions", icon: "job", name: "Partition job", role: "adds, drops days", job: "Creates partitions 7 days ahead in a transaction under an advisory lock. To retire a day, moves the cutoff under the day's lock, detaches and drops it outside any transaction block, then deletes its ride_route rows.", at: [1, 0], cards: ["postgres--pg16-advisory-xact-lock-waits", "postgres--pg16-detach-concurrently-limits"] },
    { id: "export", icon: "job", name: "Export job", role: "a closed day", job: "Reads a closed day and replaces that named day in the lake table with an overwrite filtered on the day, not a dynamic one, so every old bucket goes even when the day is empty.", at: [2, 0], cards: ["iceberg--spark-overwrite-by-filter", "iceberg--spark-insert-overwrite-atomic"] },
    { id: "lake", icon: "iceberg", name: "Lake table", role: "day, rider bucket", job: "Rides partitioned by day and by a bucket of the rider.", at: [3, 1], cards: ["iceberg--transform-bucket"] },
    { id: "compact", icon: "job", name: "Compaction job", role: "larger files", job: "Rewrites small files into larger ones.", at: [3, 0], cards: ["iceberg--compaction-reduces-file-overhead"] },
    { id: "engine", icon: "service", name: "Query engine", role: "query engine", job: "Reads the parts of the lake table that a query needs.", at: [4, 0], cards: ["iceberg--hidden-partitioning-automatic-pruning"] },
    { id: "dash", icon: "web", name: "Dashboards", role: "daily totals", job: "Show totals from the query engine and write nothing.", at: [5, 0], cards: ["iceberg--queries-not-tied-to-layout"] },
    { id: "check", icon: "job", name: "Check job", role: "alerts", job: "Alerts on rows in the default partition, no partition for tomorrow, an outsized bucket or too many files.", at: [4, 1], cards: ["postgres--pg16-default-partition-catches"] },
  ],
  edges: [
    { from: "rider", to: "api", label: "ride", kind: "data" },
    { from: "api", to: "db", label: "write", kind: "data" },
    { from: "db", to: "api", label: "history", kind: "data" },
    { from: "partitions", to: "db", label: "days", kind: "control" },
    { from: "db", to: "export", kind: "data" },
    // No word on this arrow: it would sit on the database to check line and read as its name.
    { from: "export", to: "lake", kind: "data" },
    { from: "compact", to: "lake", kind: "data" },
    { from: "lake", to: "engine", kind: "data" },
    { from: "engine", to: "dash", kind: "data" },
    { from: "db", to: "check", kind: "control" },
    { from: "lake", to: "check", kind: "control" },
  ],
};

export default topic;
