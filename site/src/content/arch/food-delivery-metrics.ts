// G9 production board. Our design from content/claims/g9.md; the flow is not run as drawn. The customer and courier apps are
// not drawn: the API node says who calls it, which keeps the board at 12 parts (the readers are split so no two arrows share an arrowhead).
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "food-delivery-metrics",
  workflow: [
    { icon: "web", title: "An order is placed in the app" },
    { icon: "kafka", title: "The outbox relay publishes its events" },
    { icon: "flink", title: "The stream job counts each window" },
    { icon: "snowflake", title: "The daily build decides a finished day" },
  ],
  scale: "A small team with one city can skip the stream job and the serving table: a dynamic table over the replicated rows is a few minutes behind, with one definition to keep.",
  endsOnNodes: true,
  // The tier order is the phone's reading order. The database is first in App and the feed first in Warehouse so the left rail
  // reaches both, and the snowflake node is last in its row so the loader's arrow reaches it on the right rail.
  tiers: [
    { label: "App", nodes: ["db", "api"] },
    { label: "Events", nodes: ["relay", "kafka", "loader"] },
    { label: "Live", nodes: ["stream", "serving"] },
    { label: "Serve", nodes: ["dash", "finance"] },
    { label: "Warehouse", nodes: ["feed", "snowflake"] },
    { label: "Build", nodes: ["daily"] },
  ],
  nodes: [
    { id: "api", icon: "api", name: "Orders API", role: "writes orders and outbox", job: "Called by the customer and courier apps. Writes the order or shift and its outbox row in one transaction, copying the placed and accepted times and the courier id into the event.", at: [0, 1], cards: ["aws--outbox-same-transaction"] },
    { id: "db", icon: "postgres", name: "PostgreSQL", role: "orders and outbox", job: "Holds the orders, the courier shifts and the outbox table. The API writes them, and support's tool writes corrections.", at: [1, 1], cards: ["aws--outbox-same-transaction"] },
    { id: "relay", icon: "service", name: "Outbox relay", role: "publishes events", job: "Reads the outbox rows in order and publishes them to the Kafka topic order-events. It may send a duplicate, so the consumers are idempotent.", at: [2, 1], cards: ["aws--outbox-duplicates-idempotent", "aws--outbox-order"] },
    { id: "kafka", icon: "kafka", name: "Kafka topics", role: "events and quarantine", job: "Holds order-events, the quarantine topic and counted_ids. A topic's timestamp is the producer's create time or the broker's append time, so the app's own time travels in the event.", at: [3, 1], cards: ["kafka--message-timestamp-create-or-append", "kafka--producer-app-resends-not-deduplicated"] },
    { id: "stream", icon: "flink", name: "Flink stream job", role: "counts by window", job: "Counts by the app's event time in 5-minute windows, removes repeats by outbox id for 2 hours, sends late events to the quarantine topic and logs each counted delivered id to counted_ids. The only writer of the serving table.", at: [3, 0], cards: ["flink--allowed-lateness-default-zero", "flink--late-data-side-output", "flink--kafka-source-record-timestamp-default"] },
    { id: "serving", icon: "dynamodb", name: "DynamoDB serving table", role: "today's windows", job: "One item per window and metric, replaced by each write. The dashboard reads today, and the days not yet closed, from it.", at: [4, 0], cards: ["aws--dynamodb-putitem-replaces"] },
    { id: "loader", icon: "service", name: "Event loader job", role: "lands every event", job: "Lands every record of order-events, the quarantine topic and counted_ids in Snowflake as order_events_raw, with its arrival time. The only writer of that table, and it only appends.", at: [4, 1], cards: ["aws--outbox-duplicates-idempotent"] },
    { id: "feed", icon: "service", name: "Change feed job", role: "copies the database", job: "Copies the database's changes into Snowflake: the current rows in orders_current and one row for each change in the history tables. Its lag is the age of every figure built on them.", at: [1, 2], cards: ["snowflake--dynamic-target-lag-relative-to-base"] },
    { id: "snowflake", icon: "snowflake", name: "Snowflake tables", role: "rows and daily tables", job: "Holds the current rows, the history tables, order_events_raw and the daily tables. Percentiles are exact when computed from rows, and approximate states can be combined across partitions.", at: [4, 2], cards: ["snowflake--approx-percentile-combine-states"] },
    { id: "daily", icon: "dbt", name: "Daily build job", role: "dbt and orchestrator", job: "Builds the day into a build copy, reconciles it by cause, swaps it in and sets the state to closed. The only writer of daily_metrics, day_state and reconcile_causes.", at: [4, 3], cards: ["azure--measure-non-additive-ratios"] },
    { id: "dash", icon: "web", name: "Dashboards", role: "today and open days", job: "Reads today's windows, and the days not yet closed, from the serving table, marked provisional. Writes nothing.", at: [5, 0], cards: ["flink--event-time-trigger-fires-at-end"] },
    { id: "finance", icon: "person", name: "Finance analysts", role: "closed days", job: "Finance, and the dashboard for a closed day, read daily_metrics through the view joined to day_state. Writes nothing.", at: [5, 2], cards: ["azure--measure-non-additive-ratios"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "api", to: "db", kind: "data", label: "writes" },
    { from: "db", to: "relay", kind: "data", label: "reads" },
    { from: "relay", to: "kafka", kind: "data", label: "sends" },
    { from: "kafka", to: "stream", kind: "data", label: "reads" },
    { from: "stream", to: "serving", kind: "data", label: "writes" },
    { from: "kafka", to: "loader", kind: "data", label: "reads" },
    { from: "loader", to: "snowflake", kind: "data", label: "lands" },
    { from: "db", to: "feed", kind: "data", label: "copies" },
    { from: "feed", to: "snowflake", kind: "data", label: "writes" },
    { from: "daily", to: "snowflake", kind: "data", label: "builds" },
    { from: "serving", to: "dash", kind: "data", label: "reads" },
    { from: "snowflake", to: "finance", kind: "data", label: "reads" },
  ],
};

export default topic;
