// E6 production board. Our design from content/claims/e6.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "orchestration-at-platform-scale",
  workflow: [
    { icon: "job", title: "Ingestion publishes a ready row" },
    { icon: "airflow", title: "Airflow starts the consumers" },
    { icon: "store", title: "Consumers read the ready rows" },
    { icon: "spark", title: "Spark builds the days" },
    { icon: "alert", title: "A check pages the owner" },
  ],
  scale: "One team with one Dag and one writer needs only its schedule: no ready rows, no pools and no outside check.",
  endsOnNodes: true,
  tiers: [
    { label: "Orchestrator", nodes: ["airflow"] },
    { label: "Writer", nodes: ["ingest"] },
    { label: "Ready", nodes: ["ready"] },
    { label: "Status", nodes: ["app"] },
    { label: "Build", nodes: ["consumers"] },
    { label: "Compute", nodes: ["spark"] },
    { label: "Tables", nodes: ["tables"] },
    { label: "Watch", nodes: ["check"] },
  ],
  nodes: [
    { id: "airflow", icon: "airflow", name: "Airflow", role: "scheduler, pools", job: "One shared deployment. Its scheduler submits the tasks of every team, and its pools limit how many tasks of a set run at once.", at: [0, 0], cards: ["airflow--scheduler-submits-tasks", "airflow--pools-limit-task-sets"] },
    { id: "app", icon: "web", name: "Status app", role: "ready or not", job: "Shows each day as ready or not, reading the ready table through its own web service. A task that does not run does not succeed, so such a day stays not ready.", at: [1, 1], cards: ["airflow--asset-updated-only-on-success"] },
    { id: "ingest", icon: "job", name: "Ingestion jobs", role: "owns rides", job: "Check the day's rows, then set the ready row. The asset update follows only if the task succeeds.", at: [0, 2], cards: ["airflow--asset-updated-only-on-success"] },
    { id: "ready", icon: "database", name: "Ready table", role: "ready rows", job: "One row per dataset, day and version, set in one guarded transaction. Each consumer keeps rows of the input versions it built from.", at: [1, 2], cards: ["airflow--asset-all-updated-since-last-run"] },
    { id: "consumers", icon: "job", name: "Consumer jobs", role: "finance, operations", job: "Finance waits on rides and fares with an AND condition, so one run follows both. Operations is started by each rides event. Both read the rows the ready row names.", at: [2, 2], cards: ["airflow--asset-and-condition", "airflow--asset-run-per-event-default"] },
    { id: "check", icon: "job", name: "Deadline check job", role: "pages the owner", job: "A deadline alert cannot report a run that was never created, so this job checks from outside that each day's ready row exists in time.", at: [1, 3], cards: ["airflow--deadline-alert-dag-run-threshold"] },
    { id: "tables", icon: "store", name: "Rides and fares tables", role: "versioned rows", job: "Hold each day's rows by version, beside other versions' rows. A crashed task is retried and finds its rows; Airflow's retry default is 0.", at: [4, 2], cards: ["airflow--default-task-retries-zero"] },
    { id: "spark", icon: "spark", name: "Spark", role: "heavy steps", job: "Runs a team's heavy step on its own executors and writes the versioned rows.", at: [3, 2], cards: ["spark--app-own-executors"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "ingest", to: "ready", kind: "data", label: "ready row" },
    { from: "ready", to: "consumers", kind: "control", label: "reads" },
    { from: "ingest", to: "airflow", kind: "control", label: "asset update" },
    { from: "airflow", to: "consumers", kind: "schedule", label: "starts" },
    { from: "ready", to: "app", kind: "control", label: "reads" },
    { from: "ready", to: "check", kind: "control", label: "reads" },
    { from: "consumers", to: "spark", kind: "control", label: "submits" },
    { from: "spark", to: "tables", kind: "data", label: "rows" },
  ],
};

export default topic;
