import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "cdc-wal-debezium",
  workflow: [
    { icon: "snowflake", title: "A stream marks how far you have read" },
    { icon: "snowflake", title: "It returns the net change since that mark" },
    { icon: "snowflake", title: "A task applies it in one transaction" },
    { icon: "snowflake", title: "A rolled back run leaves the mark in place" },
    { icon: "postgres", title: "Other ways: watermark or log capture" },
  ],
  scale:
    "One design for an online shop. A smaller setup: a scheduled function copies rows by watermark into the mirror, and it cannot see hard deletes. A shop whose readers need only current rows can stop at the mirror.",
  nodes: [
    { id: "web", icon: "web", name: "Web app", role: "shop front", job: "The shopper places and changes orders here. It calls the orders API.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Orders API", role: "function or service", job: "A Lambda function or a service. It writes order rows, then deletes the cached order after the database commit.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "cache", icon: "redis", name: "Order cache", role: "Redis", job: "Holds recently read orders. After a delete, the next read refills it from the database.", at: [1, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "db", icon: "postgres", name: "App database", role: "PostgreSQL", job: "The shop's own tables. Its change log records every committed change.", at: [0, 2], cards: ["postgres--logical-decoding-wal"] },
    { id: "capture", icon: "service", name: "Log capture service", role: "reads the log", job: "Reads the database's change log and writes change files. Every change, a delete too, carries its log position.", at: [1, 2], cards: ["aws--dms-s3-target-change-files"] },
    { id: "files", icon: "s3", name: "Change files", role: "Amazon S3", job: "Files of changes, waiting to be loaded.", at: [2, 2], cards: ["aws--dms-s3-target-change-files"] },
    { id: "pipe", icon: "snowflake", name: "Snowpipe", role: "file loader", job: "Loads each new file into the change log table, one row per change.", at: [3, 2], cards: ["snowflake--snowpipe-continuous-file-drops"] },
    { id: "changes", icon: "snowflake", name: "Change log table", role: "raw.order_changes", job: "Append only. Each row carries the operation and the log position of its change.", at: [4, 2], cards: ["snowflake--stream-append-only-type"] },
    { id: "mirror", icon: "snowflake", name: "Mirror task", role: "position check", job: "Reads its own append-only stream. In one transaction it skips changes at or below the position stored for the order, deletes or upserts the row in raw.orders and stores the new position, also for a delete of an order it never saw. It is the only writer of raw.orders and keeps one row per order id (proposed).", at: [5, 1], cards: ["snowflake--stream-one-per-consumer"] },
    { id: "raw", icon: "snowflake", name: "raw.orders", role: "mirror", job: "One row per order that exists, as the app database had it. A deleted order has no row.", at: [5, 0], cards: ["snowflake--stream-standard-type"] },
    { id: "versions", icon: "snowflake", name: "raw.order_versions", role: "last position", job: "One row per order id, deleted ones too: the highest log position applied. An older change cannot bring a deleted order back (proposed).", at: [5, 2], cards: ["snowflake--task-explicit-transaction"] },
    { id: "apply", icon: "snowflake", name: "Apply task", role: "own stream", job: "Reads its own standard stream and writes both target tables in one transaction. A row deleted from raw.orders arrives as a DELETE record.", at: [4, 0], cards: ["snowflake--task-explicit-transaction"] },
    { id: "targets", icon: "snowflake", name: "Order tables", role: "current, history", job: "orders_current and orders_history.", at: [3, 0], cards: ["snowflake--read-committed-own-changes"] },
    { id: "report", icon: "api", name: "Reporting API", role: "function or service", job: "Answers from the report cache. On a miss it queries the order tables and stores the result with an expiry.", at: [2, 0], cards: ["aws--lambda-web-api"] },
    { id: "rcache", icon: "redis", name: "Report cache", role: "Redis", job: "Holds query results until they expire.", at: [1, 0], cards: ["aws--elasticache-lazy-loading"] },
    { id: "dash", icon: "web", name: "Dashboard web app", role: "reports", job: "Shows the answer the reporting API sends back.", at: [2, 1], cards: ["aws--lambda-web-api"] },
    { id: "monitor", icon: "job", name: "Monitoring job", role: "alerts", job: "Reads task history and stream age, and alerts on a failed or suspended task or a stream close to stale.", at: [3, 1], cards: ["snowflake--task-suspend-after-failures", "snowflake--stream-stale"] },
  ],
  edges: [
    { from: "web", to: "api", label: "request", kind: "data" },
    { from: "api", to: "db", label: "write", kind: "data" },
    { from: "api", to: "cache", label: "delete", kind: "data" },
    { from: "db", to: "capture", label: "log", kind: "data" },
    { from: "capture", to: "files", label: "files", kind: "data" },
    { from: "files", to: "pipe", label: "read", kind: "data" },
    { from: "pipe", to: "changes", label: "load", kind: "data" },
    { from: "changes", to: "mirror", label: "read", kind: "data" },
    { from: "mirror", to: "raw", label: "merge", kind: "data" },
    { from: "mirror", to: "versions", label: "write", kind: "data" },
    { from: "raw", to: "apply", label: "read", kind: "data" },
    { from: "apply", to: "targets", label: "write", kind: "data" },
    { from: "targets", to: "report", label: "query", kind: "data" },
    { from: "report", to: "rcache", label: "store", kind: "data" },
    { from: "report", to: "dash", label: "reply", kind: "data" },
    { from: "apply", to: "monitor", label: "history", kind: "control" },
  ],
};

export default topic;
