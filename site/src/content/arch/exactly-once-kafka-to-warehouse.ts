// G6 production board. Our design from content/claims/g6.md; the flow is not run.
import type { ArchEdge, ArchNode, TopicArch } from "./types";

const service: ArchNode = { id: "service", icon: "api", name: "Order service", role: "writes orders", job: "Writes the order row and its event row in one database transaction.", at: [0, 0], cards: ["aws--outbox-same-transaction"] };
const db: ArchNode = { id: "db", icon: "database", name: "Order database", role: "with outbox", job: "Holds orders and the outbox rows that still need publishing.", at: [0, 1], cards: ["aws--outbox-same-transaction"] };
const raw: ArchNode = { id: "raw", icon: "snowflake", name: "Raw and error tables", role: "Snowflake", job: "Keep every delivered record with topic, partition and offset; rejected rows go to the error table.", at: [4, 0], cards: ["snowflake--error-logging-table-property"] };
const merge: ArchNode = { id: "merge", icon: "snowflake", name: "Merge task", role: "one writer", job: "Reads new raw rows from a stream, applies the version rules and sets each day's status, in one transaction.", at: [5, 0], cards: ["snowflake--task-explicit-transaction"] };
const tables: ArchNode = { id: "tables", icon: "snowflake", name: "Order tables", role: "orders and status", job: "Hold one row per order, applied ids, conflicts and day status.", at: [5, 1], cards: ["snowflake--constraints-not-enforced"] };
const dash: ArchNode = { id: "dash", icon: "web", name: "Revenue dashboard app", role: "readers", job: "Reads totals and the day's status in one query, with the input boundary checked.", at: [6, 1], cards: ["snowflake--task-one-instance-skips"] };
const monitor: ArchNode = { id: "monitor", icon: "alert", name: "Monitor job", role: "pages a person", job: "Reads consumer lag, channel errors, day status and the merge task's state, and alerts a person.", at: [4, 2], cards: ["snowflake--offset-not-proof-of-insert"] };

const warehouse = ["raw", "merge", "tables"];
const shared: ArchEdge[] = [
  { from: "raw", to: "merge", kind: "data" },
  { from: "merge", to: "tables", kind: "data" },
  { from: "tables", to: "dash", kind: "data" },
  { from: "tables", to: "monitor", kind: "control" },
  { from: "raw", to: "monitor", kind: "control" },
];

const topic: TopicArch = {
  slug: "exactly-once-kafka-to-warehouse",
  workflow: [
    { icon: "api", title: "Save order and event" },
    { icon: "kafka", title: "Publish and load raw" },
    { icon: "snowflake", title: "Merge by version" },
    { icon: "alert", title: "Check each day" },
  ],
  scale: "A small setup has no Kafka: a scheduled export of the outbox, loaded by COPY.",
  endsOnNodes: true,
  tiers: [
    { label: "Apps", nodes: ["service", "db"] },
    { label: "Relay", nodes: ["relay"] },
    { label: "Kafka", nodes: ["topic"] },
    { label: "Load", nodes: ["sink"] },
    { label: "Warehouse", nodes: warehouse },
    { label: "Serving", nodes: ["dash"] },
    { label: "Watch", nodes: ["monitor"] },
  ],
  nodes: [
    service,
    db,
    { id: "relay", icon: "job", name: "Outbox relay", role: "may send twice", job: "Publishes outbox events and each hour's manifest of event ids. It can publish a message twice.", at: [1, 1], cards: ["aws--outbox-duplicates-idempotent"] },
    { id: "topic", icon: "kafka", name: "Order topics", role: "orders, manifests", job: "Hold order events and hourly manifests, kept for the retention period.", at: [2, 1], cards: ["kafka--retention-hours-default"] },
    { id: "sink", icon: "kafka", name: "Kafka Connect sink", role: "Snowflake connector", job: "Loads each partition through a named channel and keeps its offset as the channel's token.", at: [3, 1], cards: ["snowflake--kafka-connector-offset-token"] },
    raw,
    merge,
    tables,
    dash,
    monitor,
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "service", to: "db", kind: "data" },
    { from: "db", to: "relay", kind: "data" },
    { from: "relay", to: "topic", kind: "data" },
    { from: "topic", to: "sink", kind: "data" },
    { from: "sink", to: "raw", kind: "data" },
    ...shared,
    { from: "topic", to: "monitor", kind: "control" },
  ],
};

/** The same promise without Kafka: the outbox is exported as files and loaded by COPY. The page's third tab. */
export const small: TopicArch = {
  ...topic,
  slug: "exactly-once-kafka-to-warehouse-small",
  scale: "Give each export file a new name, and keep the merge: an export can send a row twice.",
  tiers: [
    { label: "Apps", nodes: ["service", "db"] },
    { label: "Export", nodes: ["export", "files"] },
    { label: "Load", nodes: ["copy"] },
    { label: "Warehouse", nodes: warehouse },
    { label: "Serving", nodes: ["dash"] },
    { label: "Watch", nodes: ["monitor"] },
  ],
  nodes: [
    service,
    db,
    { id: "export", icon: "job", name: "Outbox export job", role: "scheduled", job: "Writes new outbox rows to files, with the same event ids.", at: [1, 1], cards: ["aws--outbox-duplicates-idempotent"] },
    { id: "files", icon: "store", name: "Export files", role: "in a stage", job: "Hold exported rows until COPY loads them.", at: [2, 1], cards: ["snowflake--copy-load-metadata-64-days"] },
    { id: "copy", icon: "snowflake", name: "COPY INTO", role: "load", job: "Loads new files into the raw table.", at: [3, 1], cards: ["snowflake--bulk-copy-from-files"] },
    // No topic, partition or channel here, so these two say their job their own way.
    { ...raw, job: "Keep every loaded record with its event id and file name.", cards: ["snowflake--bulk-copy-from-files"] },
    merge,
    tables,
    dash,
    { ...monitor, job: "Reads failed loads, day status and the merge task's state, and alerts a person.", cards: ["snowflake--bulk-abort-default"] },
  ],
  edges: [
    { from: "service", to: "db", kind: "data" },
    { from: "db", to: "export", kind: "data" },
    { from: "export", to: "files", kind: "data" },
    { from: "files", to: "copy", kind: "data" },
    { from: "copy", to: "raw", kind: "data" },
    ...shared,
  ],
};

export default topic;
