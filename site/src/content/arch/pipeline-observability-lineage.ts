// D6 production board. Our design from content/claims/d6.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "pipeline-observability-lineage",
  workflow: [
    { icon: "job", title: "Write the row" },
    { icon: "database", title: "Ask the rows" },
    { icon: "alert", title: "Open one alert" },
    { icon: "alert", title: "Close on success" },
  ],
  scale: "A small team can keep the run and alert tables in the warehouse it already has, run the alert job as one scheduled script, and watch it with one alarm on its heartbeat.",
  endsOnNodes: true,
  tiers: [
    // Order inside a tier is the phone's left-to-right order: chosen so every arrow finds a clear route there.
    { label: "Orchestration", nodes: ["scheduler"] },
    { label: "Processing", nodes: ["workers"] },
    { label: "Storage", nodes: ["runs", "warehouse"] },
    { label: "Watch", nodes: ["alerter", "alerts"] },
    { label: "Outside", nodes: ["alarm", "chat"] },
  ],
  nodes: [
    { id: "scheduler", icon: "service", name: "Scheduler service", role: "starts the jobs", job: "Starts each job for a data day. A job it never starts has no run row, so a freshness check, not these tables, finds it.", at: [0, 1], cards: ["airflow--deadline-alert-dag-run-threshold"] },
    { id: "workers", icon: "job", name: "Pipeline jobs", role: "write run rows", job: "Each worker inserts its run row and its datasets before any work, updates its heartbeat, writes its data, and finishes its own row once.", at: [1, 1], cards: ["airflow--success-leaf-can-hide-failure"] },
    { id: "runs", icon: "database", name: "Run tables", role: "runs, inputs, outputs", job: "One row per attempt, with the datasets it reads and writes. The silent and downstream queries read these rows.", at: [2, 1], cards: ["dbt--run-results-only-executed"] },
    { id: "warehouse", icon: "database", name: "Warehouse", role: "the data itself", job: "Holds the datasets the jobs build. Lineage is recorded in the run tables, not read back from here.", at: [2, 2], cards: ["snowflake--lineage-omits-filter-only-tables"] },
    { id: "alerts", icon: "database", name: "Alert table", role: "one row a problem", job: "Keyed by job, data day and kind. Opened, sent and closed by the one alert job.", at: [3, 2], cards: ["snowflake--constraints-not-enforced"] },
    { id: "alerter", icon: "alert", name: "Alert job", role: "only one runs", job: "Reads the run rows, opens, sends and closes alerts for failed and silent runs, and writes its own heartbeat metric.", at: [3, 1], cards: ["aws--alarm-missing-data-breaching"] },
    { id: "alarm", icon: "alert", name: "Alarm service", role: "outside the pipeline", job: "Reads the alert job's heartbeat metric and treats missing data as bad, so a stopped alert job is noticed.", at: [4, 1], cards: ["aws--alarm-missing-data-default"] },
    { id: "chat", icon: "web", name: "On-call chat app", role: "people read it", job: "Receives the pages from the alert job and from the alarm. The person on call then reads the run and alert tables.", at: [4, 2], cards: ["aws--composite-alarm-reduces-noise"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "scheduler", to: "workers", kind: "control" },
    { from: "workers", to: "runs", kind: "data" },
    { from: "workers", to: "warehouse", kind: "data" },
    { from: "runs", to: "alerter", kind: "data" },
    { from: "alerter", to: "alerts", kind: "data" },
    { from: "alerter", to: "chat", kind: "data" },
    { from: "alerter", to: "alarm", kind: "control" },
    { from: "alarm", to: "chat", kind: "control" },
  ],
};

export default topic;

