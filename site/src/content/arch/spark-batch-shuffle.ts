// B7 production board. Our design from content/claims/b7.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "spark-batch-shuffle",
  workflow: [
    { icon: "store", title: "Read one day" },
    { icon: "spark", title: "Shuffle by station" },
    { icon: "iceberg", title: "Replace the day" },
    { icon: "alert", title: "Alert on failure" },
  ],
  scale: "A small team needs less: one database query on a schedule. Add Spark only when the day no longer fits there.",
  endsOnNodes: true,
  tiers: [
    { label: "Rides", nodes: ["api", "db"] },
    { label: "Load", nodes: ["raw", "extract"] },
    { label: "Job", nodes: ["spark", "scheduler", "alert"] },
    { label: "Report", nodes: ["report", "repapi", "ops"] },
  ],
  nodes: [
    { id: "api", icon: "api", name: "Ride API", role: "writes rides", job: "Writes each ride to the app database.", at: [0, 0], cards: ["spark--cluster-executors"] },
    { id: "db", icon: "database", name: "App database", role: "live rides", job: "Holds the rides the app writes.", at: [1, 0], cards: ["spark--cluster-executors"] },
    { id: "extract", icon: "job", name: "Extract job", role: "one day", job: "Reads the database, writes one day as a new set of ride files, and marks that set complete last.", at: [1, 1], cards: ["spark--files-max-partition-bytes"] },
    { id: "raw", icon: "store", name: "Lake raw files", role: "ride files", job: "Holds each day's file sets, never changed once marked, and the mark naming a complete set.", at: [2, 1], cards: ["spark--files-open-cost"] },
    { id: "scheduler", icon: "job", name: "Scheduler job", role: "one run per day", job: "Starts the extract, then starts Spark once the day's files are marked complete. Never two runs at once for one day.", at: [3, 0], cards: ["iceberg--spark-insert-overwrite-atomic"] },
    { id: "spark", icon: "spark", name: "Spark job", role: "driver, executors", job: "The driver plans and executors run tasks. Reads the day's files and replaces that day in one commit. Stops if there are no input rows.", at: [3, 1], cards: ["spark--cluster-executors", "iceberg--spark-insert-overwrite-atomic"] },
    { id: "report", icon: "iceberg", name: "Report table", role: "Iceberg", job: "Holds each station's rides and revenue, partitioned by ride day.", at: [4, 1], cards: ["iceberg--spark-static-overwrite-filter"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Hears from the job when it fails, or when there are no input rows.", at: [3, 2], cards: ["spark--task-max-failures-default"] },
    { id: "repapi", icon: "api", name: "Reporting API", role: "read only", job: "Reads station totals and the day they cover.", at: [5, 1], cards: ["iceberg--spark-insert-overwrite-atomic"] },
    { id: "ops", icon: "web", name: "Operations web app", role: "readers", job: "Shows the totals with their ride day.", at: [6, 1], cards: ["iceberg--spark-insert-overwrite-atomic"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "api", to: "db", kind: "data" },
    { from: "db", to: "extract", label: "rides", kind: "data" },
    { from: "scheduler", to: "extract", kind: "schedule" },
    { from: "scheduler", to: "spark", kind: "schedule" },
    { from: "spark", to: "report", kind: "data" },
    { from: "raw", to: "scheduler", label: "done mark", kind: "control" },
    { from: "raw", to: "spark", kind: "data" },
    { from: "extract", to: "raw", label: "day", kind: "data" },
    { from: "spark", to: "alert", kind: "control" },
    { from: "report", to: "repapi", kind: "data" },
    { from: "repapi", to: "ops", kind: "data" },
  ],
};

export default topic;
