// G10 production board. Our design from content/claims/g10.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "replicate-oltp-to-lake",
  workflow: [
    { icon: "api", title: "The API writes each ride to the source" },
    { icon: "postgres", title: "The source's log keeps each change in a slot" },
    { icon: "service", title: "The capture appends each change to the change log" },
    { icon: "snowflake", title: "One task applies each change by position" },
    { icon: "s3", title: "Readers query the lake table's files" },
  ],
  scale: "A small team can run the connector with its merge every minute and the freshness probe by hand, but size the slot's disk for 72 hours of log on day one: a capture that stops leaves the task green.",
  endsOnNodes: true,
  tiers: [
    { label: "App", nodes: ["app", "api", "pg"] },
    { label: "Capture", nodes: ["capture"] },
    { label: "Warehouse", nodes: ["tables", "task", "changes"] },
    { label: "Lake and serve", nodes: ["dash", "engine", "lake"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Rider app", role: "starts and ends rides", job: "Calls the API when a rider starts or ends a ride. It writes no table itself.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Rides API", role: "writes rides", job: "Writes each ride to the rides table and sets updated_at on every insert and update. A timer in it updates the one-row heartbeat table every 10 s. It is the only writer of the source.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "pg", icon: "postgres", name: "Rides database", role: "PostgreSQL, primary and standby", job: "Holds the rides table. Its log records each change, and a slot keeps the log until the capture has read it. On PostgreSQL 17 and later, a standby set up for it lets the slot survive a failover.", at: [0, 2], cards: ["postgres--replication-slot-retains-wal", "postgres--pg17-logical-failover-needs-standby"] },
    { id: "capture", icon: "service", name: "Capture service", role: "connector or our loader", job: "Reads the slot and appends the changes: the connector writes journal tables, our loader writes the change log. It is the only writer there, and after a crash it may send a change again.", at: [1, 2], cards: ["snowflake--openflow-pg-cdc-rows-to-journal-first", "postgres--logical-slot-once-and-resend"] },
    { id: "changes", icon: "snowflake", name: "Change log table", role: "rides_changes or journal", job: "Append only: one row per change with its key, operation, position and the whole row. In the connector variant the journal tables play this part.", at: [2, 2], cards: ["snowflake--stream-append-only-type"] },
    { id: "task", icon: "snowflake", name: "Stream and apply task", role: "merge by position", job: "Reads the change log through its own stream, applies a row only if its position is higher, adds history and sets the control row. It is the only writer of the ride tables. The connector merges by key on its own schedule instead.", at: [3, 2], cards: ["snowflake--task-one-instance-skips", "snowflake--stream-range-to-transaction-start", "snowflake--openflow-pg-key-drives-merge"] },
    { id: "tables", icon: "snowflake", name: "Ride tables", role: "current, history, control", job: "rides_current, rides_history and the control row, which says loading, live or stale with the last applied position and the newest heartbeat. Readers query through a view that shows stale when that heartbeat is over 300 s old. A fix is made at the source.", at: [3, 1], cards: ["snowflake--read-committed-statement-view"] },
    { id: "lake", icon: "s3", name: "Lake files on S3", role: "external volume", job: "Where the current table's files sit when Snowflake writes it as an Iceberg table on an external volume in our own storage, so other engines read it. Snowflake storage, the other option, keeps the files for us.", at: [4, 2], cards: ["snowflake--iceberg-external-volume-own-storage", "snowflake--iceberg-snowflake-storage-option", "snowflake--openflow-pg-table-storage-format-default"] },
    { id: "engine", icon: "service", name: "Reading engine", role: "query engine", job: "Reads the current table's files through its metadata. The task's run creates the metadata on demand after it commits, and the reader refreshes it every 30 s.", at: [4, 1], cards: ["snowflake--iceberg-metadata-periodic-or-on-demand", "iceberg--reader-uses-loaded-snapshot"] },
    { id: "dash", icon: "web", name: "Freshness dashboard app", role: "probe and alerts", job: "Shows the age of the newest heartbeat a reader gets through the reading engine, with the control row, and alerts at 240 s. It writes nothing.", at: [4, 0], cards: ["snowflake--read-committed-statement-view"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "api", kind: "data", label: "calls" },
    { from: "api", to: "pg", kind: "data", label: "writes" },
    { from: "pg", to: "capture", kind: "data", label: "log" },
    { from: "capture", to: "changes", kind: "data", label: "appends" },
    { from: "changes", to: "task", kind: "data", label: "stream" },
    { from: "task", to: "tables", kind: "data", label: "writes" },
    { from: "task", to: "lake", kind: "data", label: "files" },
    { from: "lake", to: "engine", kind: "data", label: "reads" },
    { from: "engine", to: "dash", kind: "data", label: "serves" },  ],
};

export default topic;
