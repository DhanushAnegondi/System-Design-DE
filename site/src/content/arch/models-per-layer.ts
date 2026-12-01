import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "models-per-layer",
  spread: true,
  workflow: [
    { icon: "kafka", title: "Keep each message as it arrived" },
    { icon: "job", title: "Check it into one row per ride" },
    { icon: "database", title: "Model facts, dimensions and totals" },
    { icon: "alert", title: "Alert when the counts do not add up" },
  ],
  scale:
    "A small setup keeps the bronze and gold tables in one PostgreSQL, built by one scheduled job.",
  nodes: [
    { id: "web", icon: "web", name: "Rider web app", role: "start and end", job: "Sends the start and end of a ride to the ride API.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Ride API", role: "service", job: "Writes the ride, a version raised on each correction, and an outbox row in the same transaction.", at: [1, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "appdb", icon: "postgres", name: "App database", role: "PostgreSQL", job: "Holds rides, stations and the outbox.", at: [1, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "relay", icon: "job", name: "Outbox relay", role: "job", job: "Sends one message for each ride version in the outbox.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "topic", icon: "kafka", name: "Ride topic", role: "Kafka", job: "Holds the messages until they are read.", at: [0, 2], cards: ["kafka--partition-read-order"] },
    { id: "ingest", icon: "job", name: "Ingest jobs", role: "write bronze", job: "One writes each message with its topic, partition, offset and arrival time. One writes raw station rows with arrival time.", at: [1, 2], cards: ["databricks--bronze-raw-state-appended"] },
    { id: "bronze", icon: "database", name: "Bronze tables", role: "as arrived", job: "Raw ride messages and raw station rows.", at: [2, 2], cards: ["databricks--bronze-raw-state-appended"] },
    { id: "silverjob", icon: "job", name: "Silver jobs", role: "check", job: "The station job builds checked stations and the unknown row. The ride job then reads bronze rides and those stations, and writes checked rides, rejected and held rows with reasons, and repeat and replaced counts.", at: [2, 1], cards: ["databricks--silver-quality-operations"] },
    { id: "silver", icon: "database", name: "Silver tables", role: "checked rows", job: "Stations, one row per ride, quarantine and the build counts.", at: [3, 1], cards: ["databricks--silver-keeps-record-level"] },
    { id: "goldjob", icon: "job", name: "Gold job", role: "model", job: "Reads silver and builds the reporting model.", at: [3, 0], cards: ["databricks--gold-dimensional-model"] },
    { id: "gold", icon: "database", name: "Gold tables", role: "reporting", job: "Ride fact, station and rider dimensions and daily revenue.", at: [4, 0], cards: ["databricks--gold-dimensional-model"] },
    { id: "reports", icon: "api", name: "Reporting API", role: "service", job: "On a cache miss reads gold and keeps the station revenue for an assumed 5 minutes.", at: [5, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "cache", icon: "cache", name: "Report cache", role: "5 minutes", job: "Holds station revenue for repeat requests.", at: [5, 2], cards: ["aws--elasticache-lazy-loading"] },
    { id: "dashboard", icon: "web", name: "Finance web app", role: "dashboard", job: "Shows the totals and the time of the last build.", at: [5, 0], cards: ["aws--lambda-web-api"] },
    { id: "check", icon: "job", name: "Check job", role: "and alerts", job: "Alerts on counts that do not add up to bronze, on quarantined and held rows, and on gold totals that differ from silver.", at: [3, 2], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "web", to: "api", label: "send", kind: "data" },
    { from: "api", to: "appdb", label: "write", kind: "data" },
    { from: "appdb", to: "relay", label: "read", kind: "data" },
    { from: "relay", to: "topic", label: "send", kind: "data" },
    { from: "topic", to: "ingest", label: "read", kind: "data" },
    { from: "appdb", to: "ingest", label: "read", kind: "data" },
    { from: "ingest", to: "bronze", label: "write", kind: "data" },
    { from: "bronze", to: "silverjob", label: "read", kind: "data" },
    { from: "silverjob", to: "silver", label: "write", kind: "data" },
    { from: "silver", to: "goldjob", label: "read", kind: "data" },
    { from: "goldjob", to: "gold", label: "write", kind: "data" },
    { from: "gold", to: "reports", label: "read", kind: "data" },
    { from: "reports", to: "cache", label: "fill", kind: "data" },
    { from: "reports", to: "dashboard", label: "totals", kind: "data" },
    { from: "bronze", to: "check", label: "read", kind: "control" },
    { from: "silver", to: "check", label: "read", kind: "control" },
    { from: "gold", to: "check", label: "read", kind: "control" },
  ],
};

export default topic;
