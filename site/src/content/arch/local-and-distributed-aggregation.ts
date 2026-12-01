import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "local-and-distributed-aggregation",
  workflow: [
    { icon: "s3", title: "Read the files" },
    { icon: "spark", title: "Sub-total" },
    { icon: "spark", title: "Shuffle and add" },
    { icon: "database", title: "Report" },
  ],
  scale: "A small setup can drop the files, the Spark job and the stream: run one scheduled GROUP BY on a replica of the app database.",
  spread: true,
  nodes: [
    { id: "riderweb", icon: "web", name: "Rider web app", role: "the rider", job: "Sends the end of a ride.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "rideapi", icon: "api", name: "Ride API", role: "service", job: "Writes the ride to the app database, then separately sends a ride event keyed by ride ID. One write can succeed without the other; an outbox table is a way to close that gap.", at: [1, 0], cards: ["aws--lambda-web-api"] },
    { id: "appdb", icon: "postgres", name: "App database", role: "PostgreSQL", job: "Holds the rides.", at: [1, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "export", icon: "job", name: "Export job", role: "nightly", job: "Reads yesterday's rides and writes them as files, one folder per day.", at: [0, 1], cards: ["aws--s3-single-key-atomic"] },
    { id: "files", icon: "store", name: "Object storage", role: "ride files", job: "Holds the ride files by day.", at: [1, 2], cards: ["aws--s3-single-key-atomic"] },
    { id: "spark", icon: "spark", name: "Spark nightly job", role: "one day at a time", job: "Reads one day of files, groups them by station and replaces that day's rows in the warehouse.", at: [2, 2], cards: ["spark--shuffle-partitions-default"] },
    { id: "opsweb", icon: "web", name: "Operations web app", role: "readers", job: "Shows the daily and live figures with the time they were read up to.", at: [5, 1], cards: ["aws--lambda-web-api"] },
    { id: "reporting", icon: "api", name: "Reporting API", role: "service", job: "Reads the warehouse and the counts database. On a cache miss it fills the cache.", at: [4, 2], cards: ["aws--elasticache-lazy-loading"] },
    { id: "warehouse", icon: "database", name: "Warehouse", role: "station_daily", job: "station_daily keeps rides, sum and count of fares, and distinct riders for each station and day.", at: [3, 2], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "reads job stats", job: "Watches shuffle bytes, spill, and the largest and median task time, and tells a person when the job runs over its time budget.", at: [2, 1], cards: ["spark--shuffle-spills-to-disk"] },
    { id: "topic", icon: "kafka", name: "Ride-ends topic", role: "events", job: "Carries one event for each ride that ends, keyed by ride ID.", at: [2, 0], cards: ["aws--msk-managed-kafka"] },
    { id: "counter", icon: "kafka", name: "Live counter app", role: "Kafka Streams", job: "Reads the events and groups them by station. Grouping by a new key repartitions the records first.", at: [3, 0], cards: ["kafka--streams-groupby-always-repartitions"] },
    { id: "counts", icon: "database", name: "Counts database", role: "rides so far", job: "Holds the number of rides so far for each station.", at: [3, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "cache", icon: "cache", name: "Cache", role: "assumed 5 min", job: "Keeps the figures and their 'read up to' time for an assumed 5 minutes.", at: [5, 2], cards: ["aws--elasticache-lazy-loading"] },
  ],
  edges: [
    { from: "riderweb", to: "rideapi", label: "end", kind: "data" },
    { from: "rideapi", to: "appdb", label: "save", kind: "data" },
    { from: "rideapi", to: "topic", label: "send", kind: "data" },
    { from: "appdb", to: "export", label: "rides", kind: "data" },
    { from: "export", to: "files", label: "files", kind: "data" },
    { from: "files", to: "spark", label: "day", kind: "data" },
    { from: "spark", to: "warehouse", label: "replace", kind: "data" },
    { from: "spark", to: "alert", label: "stats", kind: "control" },
    { from: "topic", to: "counter", label: "read", kind: "data" },
    { from: "counter", to: "counts", label: "count", kind: "data" },
    { from: "warehouse", to: "reporting", label: "daily", kind: "data" },
    { from: "counts", to: "reporting", label: "live", kind: "data" },
    { from: "reporting", to: "cache", label: "fill", kind: "data" },
    { from: "reporting", to: "opsweb", label: "show", kind: "data" },
  ],
};

export default topic;
