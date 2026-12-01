// F3 production board. Our design from content/claims/f3.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "cdc-to-lakehouse",
  workflow: [
    { icon: "api", title: "The API writes each ride to the source" },
    { icon: "postgres", title: "The source's log records each change" },
    { icon: "service", title: "The loader appends one change row per change" },
    { icon: "snowflake", title: "One task applies each row by position" },
    { icon: "web", title: "Readers take the current and history tables" },
  ],
  scale: "A small team can keep one task on a 5-minute schedule and run the count check by hand, but set the gap alert between the source and the change log on day one: a stopped loader leaves the task green.",
  endsOnNodes: true,
  tiers: [
    { label: "App", nodes: ["app", "api", "pg"] },
    { label: "Capture", nodes: ["loader"] },
    { label: "Warehouse", nodes: ["tables", "task", "changes"] },
    { label: "Serve", nodes: ["dash", "analysts", "finance"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Rider app", role: "starts and ends rides", job: "Calls the API when a rider starts a ride, ends it and pays. It writes no table itself.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Rides API", role: "writes rides", job: "Writes each ride to the rides table and sets updated_at on every insert and update. It is the only writer of the source.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "pg", icon: "postgres", name: "Rides database", role: "PostgreSQL source", job: "Holds the rides table, keyed by ride_id. Its own log records each change, a delete too.", at: [0, 2], cards: ["postgres--logical-decoding-wal", "postgres--replica-identity-wal"] },
    { id: "loader", icon: "service", name: "Capture loader service", role: "reads the log", job: "Reads the source's log and appends one change row per change to the change log. It is the only writer there and may resend after a crash.", at: [1, 2], cards: ["snowflake--openflow-pg-cdc-rows-to-journal-first", "postgres--logical-slot-once-and-resend"] },
    { id: "changes", icon: "snowflake", name: "Change log table", role: "rides_changes", job: "Append only: one row per change with key, operation, position and the whole row. Only an erasure deletes rows.", at: [2, 2], cards: ["snowflake--stream-append-only-type"] },
    { id: "task", icon: "snowflake", name: "Apply task", role: "own stream", job: "Reads its own stream, then in one transaction applies each row only if its position is higher, adds history and sets the control row.", at: [3, 2], cards: ["snowflake--task-explicit-transaction", "snowflake--stream-advance-on-commit"] },
    { id: "tables", icon: "snowflake", name: "Ride tables", role: "current, history, control", job: "rides_current, rides_history and the control row. The task alone writes them, and a fix is made at the source.", at: [3, 1], cards: ["snowflake--read-committed-statement-view"] },
    { id: "dash", icon: "api", name: "Dashboard API", role: "rides in progress", job: "Answers the operations dashboard from the current table and the control row, read in one statement.", at: [4, 0], cards: ["snowflake--read-committed-statement-view"] },
    { id: "analysts", icon: "web", name: "Analyst SQL app", role: "every version", job: "Reads the history table to see every version of a ride. It never reads the stream or the change log.", at: [4, 1], cards: ["snowflake--read-committed-statement-view"] },
    { id: "finance", icon: "job", name: "Finance daily job", role: "closed days", job: "Sums revenue for a day from the current table and stores the position it read, so a correction reopens that day.", at: [4, 2], cards: ["snowflake--read-committed-statement-view"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "api", kind: "data", label: "calls" },
    { from: "api", to: "pg", kind: "data", label: "writes" },
    { from: "pg", to: "loader", kind: "data", label: "reads" },
    { from: "loader", to: "changes", kind: "data", label: "appends" },
    { from: "changes", to: "task", kind: "data", label: "reads" },
    { from: "task", to: "tables", kind: "data", label: "writes" },
    { from: "tables", to: "dash", kind: "data" },
    { from: "tables", to: "analysts", kind: "data" },
    { from: "tables", to: "finance", kind: "data" },
  ],
};

export default topic;
