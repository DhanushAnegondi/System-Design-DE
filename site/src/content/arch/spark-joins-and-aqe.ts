// B8 production board. Our design from content/claims/b8.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "spark-joins-and-aqe",
  workflow: [
    { icon: "store", title: "Read one day" },
    { icon: "spark", title: "Choose the join" },
    { icon: "iceberg", title: "Replace the day" },
    { icon: "alert", title: "Check the rows" },
  ],
  scale: "A small team needs less: one database and a scheduled SQL join. Add Spark only when the join no longer fits there.",
  endsOnNodes: true,
  tiers: [
    { label: "Product", nodes: ["web", "api", "appdb"] },
    { label: "Load", nodes: ["scheduler", "extract", "raw"] },
    { label: "Join", nodes: ["alert", "spark", "enriched"] },
    { label: "Readers", nodes: ["report", "ops"] },
  ],
  nodes: [
    { id: "web", icon: "web", name: "Ride web app", role: "rides and payments", job: "Sends ride and payment actions.", at: [0, 0], cards: ["spark--shuffle-key-values-colocated"] },
    { id: "api", icon: "api", name: "Ride API", role: "writes records", job: "Writes rides, payments, members and stations to the operational database.", at: [1, 0], cards: ["spark--shuffle-key-values-colocated"] },
    { id: "appdb", icon: "database", name: "Operational database", role: "live records", job: "Holds rides, payments, members and stations.", at: [2, 0], cards: ["spark--shuffle-key-values-colocated"] },
    { id: "extract", icon: "job", name: "Extract job", role: "one day", job: "Reads the database and replaces one day of rides and payments, and all members and stations, one commit per table. It marks the day complete last.", at: [2, 1], cards: ["spark--shuffle-key-values-colocated"] },
    { id: "raw", icon: "store", name: "Lake raw tables", role: "four inputs", job: "Holds the four inputs the join reads, and the mark that a day is complete.", at: [1, 1], cards: ["spark--shuffle-expensive-io"] },
    { id: "scheduler", icon: "job", name: "Scheduler job", role: "one run per day", job: "Starts one join run for a day, and never two at once for the same day.", at: [0, 1], cards: ["iceberg--spark-insert-overwrite-atomic"] },
    { id: "spark", icon: "spark", name: "Spark join job", role: "joins four tables", job: "Checks the lookup keys are unique, joins the four inputs and replaces that day's enriched rides in one commit.", at: [1, 2], cards: ["spark--aqe-reoptimizes-mid-query"] },
    { id: "enriched", icon: "iceberg", name: "Enriched table", role: "Iceberg", job: "Holds the joined rides, partitioned by ride day.", at: [2, 2], cards: ["iceberg--spark-insert-overwrite-atomic"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Hears from the job when it fails, or when rows out differ from rides in.", at: [0, 2], cards: ["spark--web-ui-join-output-rows"] },
    { id: "report", icon: "api", name: "Reporting API", role: "totals", job: "Reads the enriched table for totals by station and plan.", at: [2, 3], cards: ["iceberg--spark-insert-overwrite-atomic"] },
    { id: "ops", icon: "web", name: "Operations web app", role: "readers", job: "Shows the totals and the day they cover.", at: [1, 3], cards: ["iceberg--spark-insert-overwrite-atomic"] },
  ],
  edges: [
    { from: "web", to: "api", label: "act", kind: "data" },
    { from: "api", to: "appdb", label: "save", kind: "data" },
    { from: "appdb", to: "extract", label: "rows", kind: "data" },
    { from: "extract", to: "raw", label: "day", kind: "data" },
    { from: "raw", to: "spark", kind: "data" },
    { from: "scheduler", to: "spark", kind: "schedule" },
    { from: "spark", to: "enriched", kind: "data" },
    { from: "spark", to: "alert", kind: "control" },
    { from: "enriched", to: "report", kind: "data" },
    { from: "report", to: "ops", kind: "data" },
  ],
};

export default topic;
