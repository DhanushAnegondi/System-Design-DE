import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "enrichment-joins",
  workflow: [
    { icon: "kafka", title: "A ride ends" },
    { icon: "flink", title: "Join the price" },
    { icon: "flink", title: "Match the payment" },
    { icon: "postgres", title: "Report revenue" },
  ],
  scale:
    "A small setup can drop the topics and the stream job, and run a scheduled SQL join in the warehouse against the price history.",
  spread: true,
  nodes: [
    { id: "adminweb", icon: "web", name: "Pricing admin web app", role: "a person", job: "A person changes the price of a zone.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "pricingapi", icon: "api", name: "Pricing API", role: "service", job: "Adds the change to the price history table, zone_price_history.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "appdb", icon: "postgres", name: "App database", role: "PostgreSQL", job: "Holds rides, riders and the price history, with a sent mark on each price row.", at: [2, 0], cards: ["postgres--pg16-transaction-atomic", "postgres--pg16-sequence-nextval-non-blocking"] },
    { id: "publisher", icon: "lambda", name: "Price publisher", role: "a Lambda function", job: "Reads price rows not yet marked sent, sends them keyed by zone with their row ID and valid-from time, then marks each row sent once Kafka confirms it. After a crash it may send a row again.", at: [2, 1], cards: ["aws--lambda-web-api"] },
    { id: "cache", icon: "cache", name: "Cache", role: "assumed 5 min", job: "Keeps the figures and their 'read up to' time for an assumed 5 minutes.", at: [5, 2], cards: ["aws--elasticache-lazy-loading"] },
    { id: "riderweb", icon: "web", name: "Rider web app", role: "the rider", job: "Sends the end of a ride.", at: [0, 2], cards: ["aws--lambda-web-api"] },
    { id: "rideapi", icon: "api", name: "Ride API", role: "service", job: "Writes the ride and rider to the app database, and sends a ride-end event with the time it happened. One can succeed without the other; an outbox table written in the same transaction closes that gap.", at: [1, 2], cards: ["aws--lambda-web-api", "aws--outbox-dual-write", "aws--outbox-same-transaction"] },
    { id: "topics", icon: "kafka", name: "Event topics", role: "three topics", job: "ride-ends from the ride API, payments from the payment service, zone-prices from the price publisher.", at: [2, 2], cards: ["aws--msk-managed-kafka"] },
    { id: "flink", icon: "flink", name: "Flink job", role: "stream joins", job: "Joins each ride to the price at its time, looks up the rider's plan, and matches the payment within 10 minutes with a left interval join, so an unpaid ride comes out once that deadline passes.", at: [3, 0], cards: ["flink--temporal-join-version-at-time", "flink--interval-join-bounded", "flink--lookup-join-external-system"] },
    { id: "analytics", icon: "database", name: "Analytics database", role: "results", job: "Holds priced rides, payment matches, unpaid rides past the 10-minute deadline, and rides with no price.", at: [4, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "reporting", icon: "api", name: "Reporting API", role: "service", job: "Reads revenue, unmatched counts (missing price or unpaid after the payment deadline) and the newest ride time. On a cache miss it fills the cache.", at: [5, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "payments", icon: "service", name: "Payment service", role: "their service", job: "Sends a payment event with the ride ID and the payment time.", at: [4, 2], cards: ["flink--interval-join-bounded"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "reads metrics", job: "Tells a person when the watermark stops moving or the share of empty prices rises.", at: [4, 0], cards: ["flink--source-idle-timeout"] },
    { id: "opsweb", icon: "web", name: "Operations web app", role: "readers", job: "Shows the figures and the time they were read up to.", at: [5, 0], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "adminweb", to: "pricingapi", label: "change", kind: "data" },
    { from: "pricingapi", to: "appdb", label: "write", kind: "data" },
    { from: "appdb", to: "publisher", label: "rows", kind: "data" },
    { from: "publisher", to: "appdb", label: "sent", kind: "control" },
    { from: "publisher", to: "topics", label: "prices", kind: "data" },
    { from: "riderweb", to: "rideapi", label: "end", kind: "data" },
    { from: "rideapi", to: "appdb", label: "save", kind: "data" },
    { from: "rideapi", to: "topics", label: "send", kind: "data" },
    { from: "payments", to: "topics", label: "paid", kind: "data" },
    { from: "topics", to: "flink", label: "read", kind: "data" },
    { from: "appdb", to: "flink", label: "plan", kind: "data" },
    { from: "flink", to: "analytics", label: "write", kind: "data" },
    { from: "flink", to: "alert", label: "stats", kind: "control" },
    { from: "analytics", to: "reporting", label: "read", kind: "data" },
    { from: "reporting", to: "cache", label: "fill", kind: "data" },
    { from: "reporting", to: "opsweb", label: "show", kind: "data" },
  ],
};

export default topic;
