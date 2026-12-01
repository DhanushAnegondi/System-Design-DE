// C6 production board. Our design from content/claims/c6.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "windows-and-stream-joins",
  workflow: [
    { icon: "kafka", title: "Rides and payments arrive" },
    { icon: "flink", title: "Join them as they come" },
    { icon: "job", title: "Check the day overnight" },
    { icon: "web", title: "Show finance the result" },
  ],
  scale: "A small team can skip the stream job and run the batch join every few minutes.",
  endsOnNodes: true,
  tiers: [
    { label: "Apps", nodes: ["apps"] },
    { label: "Kafka", nodes: ["topics"] },
    { label: "Processing", nodes: ["join", "rawwriter", "nightly"] },
    { label: "PostgreSQL", nodes: ["results", "raw"] },
    { label: "Finance", nodes: ["billing", "web"] },
    { label: "Watch", nodes: ["monitor"] },
  ],
  nodes: [
    { id: "apps", icon: "api", name: "Ride and payment APIs", role: "two services", job: "Send ride-ended and payment-received events. Each also gives the nightly job a list of what it sent.", at: [0, 1], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "topics", icon: "kafka", name: "Event topics", role: "two topics", job: "ride-ended and payment-received.", at: [1, 2], cards: ["flink--two-input-watermark-min"] },
    { id: "join", icon: "flink", name: "Join job", role: "interval join", job: "Matches each payment to its ride and writes ride_payments, one row per payment id.", at: [2, 2], cards: ["flink--interval-join-bounded"] },
    { id: "rawwriter", icon: "job", name: "Raw event writer", role: "keeps everything", job: "Reads both topics and saves every event once per id, matched or not. Changed content for an id is kept for review.", at: [2, 0], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "results", icon: "postgres", name: "Result tables", role: "two tables", job: "ride_payments from the join job, ride_payment_status from the nightly job only.", at: [3, 1], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "raw", icon: "postgres", name: "Raw tables", role: "every event", job: "Every ride and payment received, whether or not it matched, and the conflicts.", at: [3, 0], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "nightly", icon: "job", name: "Nightly job", role: "batch join", job: "Checks the raw tables against the services' lists, then marks each ride paid in time, paid late, unpaid or provisional.", at: [2, 1], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "billing", icon: "api", name: "Billing API", role: "reads results", job: "Reads the two result tables.", at: [4, 0], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "web", icon: "web", name: "Finance web app", role: "readers", job: "Asks the billing API what was paid and what is still provisional.", at: [5, 0], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "monitor", icon: "alert", name: "Alerting", role: "reads metrics", job: "Watches the join job's watermark and state size, and the result tables.", at: [3, 2], cards: ["flink--idle-input-holds-watermark"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "raw", to: "nightly", kind: "data" },
    { from: "topics", to: "join", kind: "data" },
    { from: "results", to: "monitor", kind: "control" },
    { from: "join", to: "results", kind: "data" },
    { from: "nightly", to: "results", kind: "data" },
    { from: "join", to: "monitor", kind: "control" },
    { from: "apps", to: "nightly", label: "sent list", kind: "data" },
    { from: "topics", to: "rawwriter", kind: "data" },
    { from: "rawwriter", to: "raw", kind: "data" },
    { from: "apps", to: "topics", label: "send", kind: "data" },
    { from: "results", to: "billing", kind: "data" },
    { from: "billing", to: "web", kind: "data" },
  ],
};

export default topic;
