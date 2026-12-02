import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "concurrency-limits",
  workflow: [
    { icon: "airflow", title: "Limit runs" },
    { icon: "job", title: "Load a day" },
    { icon: "postgres", title: "Guard the write" },
    { icon: "alert", title: "Check counts" },
  ],
  scale: "A small setup can run one scheduled script at a time, with the same two guards.",
  // Phone rows: Airflow sits next to the jobs it starts, so no arrow takes a side rail past the inputs.
  tiers: [
    { label: "Inputs", nodes: ["exports", "files"] },
    { nodes: ["airflow"] },
    { label: "Jobs", nodes: ["balance", "dayload"] },
    { label: "Postgres", nodes: ["balances", "rides"] },
    { label: "Serving", nodes: ["api", "web"] },
    { label: "Watching", nodes: ["monitor"] },
  ],
  nodes: [
    { id: "exports", icon: "service", name: "Export job", role: "write files", job: "Write ride files and one movement file per station group and day, empty if nothing moved.", at: [0, 1], cards: ["airflow--task-idempotent-rerun"] },
    { id: "files", icon: "store", name: "Input files", role: "by day", job: "Hold the ride input files and the movement files the jobs read.", at: [1, 1], cards: ["airflow--pass-large-data-by-path"] },
    { id: "dayload", icon: "job", name: "Day load task", role: "8 connections", job: "Marks its attempt open, writes that attempt's rows to staging, then reads them and the day's stored versions and publishes in one transaction. A scheduled cleanup task of this job closes dead attempts and deletes their staging rows.", at: [2, 1], cards: ["spark--jdbc-numpartitions-connections"] },
    { id: "airflow", icon: "airflow", name: "Airflow", role: "run limits", job: "Starts tasks within the workflow, backfill and pool limits.", at: [4, 0], cards: ["airflow--pools-limit-task-sets"] },
    { id: "balance", icon: "job", name: "Balance task", role: "one at a time", job: "Locks the state row, reads the movements and the previous day, and commits counts, input hash and last day together.", at: [3, 0], cards: ["postgres--pg16-for-update-locks-rows"] },
    { id: "rides", icon: "postgres", name: "Ride tables", role: "staging, days", job: "Hold the attempts table, each attempt's staging rows, and each ride day's rows with code version, input version and content hash.", at: [2, 2], cards: ["postgres--transaction-all-or-nothing"] },
    { id: "balances", icon: "postgres", name: "Balance tables", role: "and state row", job: "Hold station counts, each day's input hash, the last applied day and the code version.", at: [3, 2], cards: ["postgres--read-committed-is-default"] },
    { id: "api", icon: "api", name: "Report API", role: "service", job: "Reads counts and the last applied day.", at: [4, 2], cards: ["aws--lambda-web-api"] },
    { id: "web", icon: "web", name: "Operations web app", role: "readers", job: "Shows each station's count and how fresh it is.", at: [5, 2], cards: ["aws--lambda-web-api"] },
    { id: "monitor", icon: "alert", name: "Monitoring job", role: "checks and alerts", job: "Recounts each station from the movement files, watches how far the last day trails, and tells a person.", at: [3, 3], cards: ["aws--cloudwatch-missing-data-default"] },
  ],
  edges: [
    { from: "exports", to: "files", kind: "data" },
    { from: "files", to: "dayload", kind: "data" },
    { from: "files", to: "balance", kind: "data" },
    { from: "airflow", to: "dayload", kind: "schedule" },
    { from: "airflow", to: "balance", kind: "schedule" },
    { from: "dayload", to: "rides", kind: "data" },
    { from: "rides", to: "dayload", kind: "data" },
    { from: "balance", to: "balances", kind: "data" },
    { from: "balances", to: "balance", kind: "data" },
    { from: "balances", to: "api", kind: "data" },
    { from: "api", to: "web", kind: "data" },
    { from: "balances", to: "monitor", kind: "data" },
    { from: "files", to: "monitor", kind: "data" },
  ],
};

export default topic;
