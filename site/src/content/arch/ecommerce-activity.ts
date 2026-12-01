// G18 production board. Our design from content/claims/g18.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "ecommerce-activity",
  workflow: [
    { icon: "device", title: "Send events" },
    { icon: "kafka", title: "Keep them" },
    { icon: "snowflake", title: "Count once" },
    { icon: "web", title: "Show both" },
  ],
  scale: "A shop with a few events a second needs less: write events to a table in its own database and run one query every few minutes.",
  endsOnNodes: true,
  // The tier order is the phone's reading order.
  tiers: [
    { label: "Shoppers", nodes: ["apps"] },
    { label: "Collect", nodes: ["collector"] },
    { label: "Log", nodes: ["kafka"] },
    { label: "Live", nodes: ["flink", "live"] },
    { label: "Serve", nodes: ["dash"] },
    { label: "Daily", nodes: ["connector", "tables", "tasks"] },
    { label: "Orders", nodes: ["orders", "export"] },
  ],
  nodes: [
    { id: "apps", icon: "device", name: "Shop apps", role: "web and mobile", job: "Give each event an id once, keep unsent events and resend them unchanged. Our apps drop an unsent event after 3 days.", at: [0, 1], cards: ["kafka--producer-app-resends-not-deduplicated"] },
    { id: "collector", icon: "api", name: "Collection API", role: "the collector", job: "Checks each event, stamps the received time, and writes it to the events topic or the rejected topic.", at: [1, 1], cards: ["kafka--acks-all-in-sync-guarantee"] },
    { id: "kafka", icon: "kafka", name: "Kafka topics", role: "events and rejected", job: "Two topics with 3 copies each. The events topic is keyed by visit id.", at: [2, 1], cards: ["kafka--same-key-same-partition"] },
    { id: "flink", icon: "flink", name: "Live job", role: "Apache Flink", job: "Counts events per step in 1 minute windows on received time.", at: [2, 0], cards: ["flink--kafka-per-partition-watermarks"] },
    { id: "live", icon: "dynamodb", name: "DynamoDB live store", role: "counts by minute", job: "Holds one item per step and minute; a write for the same pair replaces it.", at: [3, 0], cards: ["aws--dynamodb-putitem-replaces"] },
    { id: "connector", icon: "snowflake", name: "Snowflake sink", role: "Kafka connector", job: "The Snowflake Connector for Kafka loads every record of the events topic into the raw table.", at: [3, 1], cards: ["snowflake--kafka-connector-v4-exactly-once"] },
    { id: "tables", icon: "snowflake", name: "Snowflake tables", role: "raw to reports", job: "Hold raw rows, kept events, daily tables and the order copy.", at: [4, 1], cards: ["snowflake--stream-append-only-type"] },
    { id: "tasks", icon: "snowflake", name: "Daily jobs", role: "Snowflake tasks", job: "One inserts new event ids every 5 minutes; one rebuilds three days of the daily tables every hour.", at: [5, 1], cards: ["snowflake--task-one-instance-skips"] },
    { id: "orders", icon: "postgres", name: "Order database", role: "PostgreSQL", job: "The record of orders and money, written by the shop's order service.", at: [3, 2], cards: ["postgres--pg16-repeatable-read-one-snapshot"] },
    { id: "export", icon: "airflow", name: "Order export job", role: "Airflow job", job: "Each night exports the orders of the last 35 full days to a staging table. That range of the order copy is replaced only if the counts match and are above zero.", at: [4, 2], cards: ["airflow--max-active-runs-per-dag"] },
    { id: "dash", icon: "web", name: "Dashboards", role: "what the team sees", job: "A dashboard app reads live numbers from the live store and daily numbers from Snowflake.", at: [4, 0], cards: ["aws--dynamodb-putitem-replaces"] },
  ],
  // The order matters to the router.
  edges: [
    { from: "apps", to: "collector", label: "send", kind: "data" },
    { from: "collector", to: "kafka", kind: "data" },
    { from: "kafka", to: "connector", kind: "data" },
    { from: "connector", to: "tables", label: "raw", kind: "data" },
    { from: "live", to: "dash", kind: "data" },
    { from: "tables", to: "tasks", kind: "data" },
    { from: "tasks", to: "tables", kind: "data" },
    { from: "orders", to: "export", kind: "data" },
    { from: "export", to: "tables", kind: "data" },
    { from: "tables", to: "dash", kind: "data" },
    { from: "kafka", to: "flink", kind: "data" },
    { from: "flink", to: "live", kind: "data" },
  ],
};

export default topic;
