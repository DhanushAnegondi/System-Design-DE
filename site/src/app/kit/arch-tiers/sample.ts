// Lab sample for the tiers board (AD-1): an order platform from the app to a dashboard. Not a page's data.
import type { TopicArch } from "@/content/arch/types";

export const sample: TopicArch = {
  slug: "kit-arch-tiers",
  workflow: [],
  tiers: [
    { label: "Sources", nodes: ["api", "postgres"] },
    { label: "Change stream", nodes: ["connect", "topic"] },
    { label: "Processing", nodes: ["spark"] },
    { label: "Lakehouse", nodes: ["glue", "s3"] },
    { label: "Serving", nodes: ["dashboard", "athena"] },
    { label: "Orchestration", nodes: ["airflow"] },
  ],
  nodes: [
    { id: "api", icon: "api", name: "Orders API", role: "writes orders", job: "Takes each order from the shop and writes it to the app database.", at: [0, 0], cards: [] },
    { id: "postgres", icon: "postgres", name: "Postgres", role: "app database", job: "Holds the orders. Its write-ahead log records every change.", at: [0, 1], cards: [] },
    { id: "connect", icon: "kafka", name: "Kafka Connect", role: "change capture", job: "A source connector reads the log and writes one record per change.", at: [1, 1], cards: [] },
    { id: "topic", icon: "kafka", name: "Kafka topic", role: "order changes", job: "Keeps the changes in write order within each partition.", at: [2, 1], cards: [] },
    { id: "spark", icon: "spark", name: "Spark", role: "stream job", job: "Reads the changes, writes data files and commits them to the table.", at: [3, 1], cards: [] },
    { id: "airflow", icon: "airflow", name: "Airflow", role: "scheduler", job: "Starts the Spark compaction job every night.", at: [3, 0], cards: [] },
    { id: "glue", icon: "glue", name: "Glue catalog", role: "table pointer", job: "Points at the current metadata of each table.", at: [4, 0], cards: [] },
    { id: "s3", icon: "s3", name: "Amazon S3", role: "table files", job: "Stores the Iceberg data and metadata files.", at: [4, 1], cards: [] },
    { id: "athena", icon: "athena", name: "Athena", role: "query engine", job: "Looks the table up in the catalog and reads its files.", at: [4, 2], cards: [] },
    { id: "dashboard", icon: "web", name: "Dashboard", role: "reports", job: "Shows orders by hour from the query results.", at: [3, 2], cards: [] },
  ],
  edges: [
    { from: "api", to: "postgres", kind: "data" },
    { from: "postgres", to: "connect", kind: "data" },
    { from: "connect", to: "topic", kind: "data" },
    { from: "topic", to: "spark", kind: "data" },
    { from: "airflow", to: "spark", kind: "schedule" },
    { from: "spark", to: "glue", kind: "control" },
    { from: "spark", to: "s3", kind: "data" },
    { from: "s3", to: "athena", kind: "data", label: "read" },
    { from: "athena", to: "dashboard", kind: "data" },
  ],
};
