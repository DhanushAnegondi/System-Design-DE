// C6 production board. Our design from content/claims/c6.md; the flow is not run.
import type { ArchNode, TopicArch } from "./types";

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
    { label: "Processing", nodes: ["join", "nightly", "rawwriter"] },
    { label: "PostgreSQL", nodes: ["results", "raw"] },
    { label: "Finance", nodes: ["billing", "web"] },
    { label: "Watch", nodes: ["monitor"] },
  ],
  nodes: [
    { id: "apps", icon: "api", name: "Ride and payment APIs", role: "two services", job: "Send ride-ended and payment-received events. In our design each also gives the nightly job a list of what it sent.", at: [0, 1], cards: ["kafka--producers-publish-events"] },
    { id: "topics", icon: "kafka", name: "Event topics", role: "two topics", job: "ride-ended and payment-received.", at: [1, 2], cards: ["flink--two-input-watermark-min"] },
    { id: "join", icon: "flink", name: "Join job", role: "interval join", job: "Matches each payment to its ride and writes ride_payments, one row per payment id.", at: [2, 2], cards: ["flink--interval-join-bounded"] },
    { id: "rawwriter", icon: "job", name: "Raw event writer", role: "keeps everything", job: "Reads both topics and saves every event once per id, matched or not. Our rule: changed content for an id is kept for review.", at: [2, 0], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "results", icon: "postgres", name: "Result tables", role: "two tables", job: "Our rule: ride_payments is written by the join job, ride_payment_status by the nightly job only. PostgreSQL lets another role use a table only after a grant.", at: [3, 1], cards: ["postgres--pg16-privileges-must-be-granted"] },
    { id: "raw", icon: "postgres", name: "Raw tables", role: "every event", job: "Every ride and payment received, whether or not it matched. Our rule: it also keeps the conflicts.", at: [3, 0], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "nightly", icon: "job", name: "Nightly job", role: "batch join", job: "Our check: it compares the raw tables with the services' lists, then marks each ride paid in time, paid late, unpaid or provisional. It reads one date in one Repeatable Read transaction, so every read sees the same data.", at: [2, 1], cards: ["postgres--pg16-repeatable-read-one-snapshot"] },
    { id: "billing", icon: "api", name: "Billing API", role: "reads results", job: "Reads the two result tables.", at: [4, 0], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "web", icon: "web", name: "Finance web app", role: "readers", job: "Asks the billing API what was paid and what is still provisional.", at: [5, 0], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "monitor", icon: "alert", name: "Alerting", role: "reads metrics", job: "Watches the join job's watermark and state size, and the result tables.", at: [3, 2], cards: ["flink--idle-input-holds-watermark"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "nightly", to: "results", kind: "data" },
    { from: "topics", to: "join", kind: "data" },
    { from: "results", to: "monitor", kind: "control" },
    { from: "join", to: "results", kind: "data" },
    { from: "raw", to: "nightly", kind: "data" },
    { from: "join", to: "monitor", kind: "control" },
    { from: "topics", to: "rawwriter", kind: "data" },
    { from: "rawwriter", to: "raw", kind: "data" },
    { from: "apps", to: "topics", label: "send", kind: "data" },
    { from: "results", to: "billing", kind: "data" },
    { from: "billing", to: "web", kind: "data" },
  ],
};

const part = (id: string, at: ArchNode["at"]): ArchNode => ({ ...topic.nodes.find((n) => n.id === id)!, at });

/**
 * What the nightly job reads and writes, as the deck's second board. Not in the index. The services' sent list is drawn
 * only here: with it the production board crosses two wires, apps>nightly over topics>rawwriter at 1440 and
 * nightly>results over rawwriter>raw at 390, and no order of its tiers, nodes or arrows removes both
 * (results/open-fixes/item3/c6-moves.txt, narrow-all.ts).
 */
export const nightlyCheck: TopicArch = {
  ...topic,
  slug: "windows-and-stream-joins-nightly",
  scale: undefined,
  tiers: [
    { label: "Apps", nodes: ["apps"] },
    { label: "Processing", nodes: ["nightly"] },
    { label: "PostgreSQL", nodes: ["raw", "results"] },
  ],
  nodes: [part("apps", [0, 0]), part("nightly", [1, 0]), part("raw", [1, 1]), part("results", [2, 1])],
  edges: [
    { from: "apps", to: "nightly", label: "list", kind: "data" },
    { from: "raw", to: "nightly", kind: "data" },
    { from: "nightly", to: "results", kind: "data" },
  ],
};

export default topic;
