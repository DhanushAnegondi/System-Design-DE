// G4 production board. Our design from content/claims/g4.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "two-year-backfill",
  workflow: [
    { icon: "spark", title: "Copy history aside" },
    { icon: "airflow", title: "Replay new changes" },
    { icon: "database", title: "Compare with source" },
    { icon: "iceberg", title: "Point the view" },
  ],
  scale: "If readers can accept both rules side by side, skip the second table and take turns.",
  endsOnNodes: true,
  // The tier order is the phone's reading order.
  tiers: [
    { label: "Source", nodes: ["db", "replica"] },
    { label: "Jobs", nodes: ["hourly", "replay", "bulk"] },
    { label: "Storage", nodes: ["old", "batches", "new"] },
    { label: "Readers", nodes: ["view"] },
  ],
  nodes: [
    { id: "db", icon: "postgres", name: "Order database", role: "PostgreSQL", job: "The shop writes orders here. A trigger raises each order's row version on every update.", at: [0, 0], cards: ["postgres--before-trigger-modifies-new"] },
    { id: "replica", icon: "postgres", name: "Read replica", role: "a following copy", job: "Serves the bulk copy through 4 readers, once it has replayed past our noted position.", at: [0, 2], cards: ["postgres--pg16-hot-standby-eventually-consistent"] },
    { id: "hourly", icon: "airflow", name: "Hourly load", role: "Airflow job", job: "Keeps each window's changes as a batch and merges them into the old table.", at: [1, 0], cards: ["postgres--copy-query-result"] },
    { id: "bulk", icon: "spark", name: "Bulk copy job", role: "Spark", job: "Fills the new table one placed day per task.", at: [1, 2], cards: ["iceberg--spark-overwrite-isolation-level"] },
    { id: "replay", icon: "airflow", name: "Replay loader job", role: "one at a time", job: "After the bulk copy has ended, merges kept batches into the new table, oldest first.", at: [1, 1], cards: ["airflow--max-active-runs-per-dag"] },
    { id: "batches", icon: "store", name: "Kept batch files", role: "one per window", job: "The change file of each hourly window, kept 14 days.", at: [2, 1], cards: ["postgres--copy-query-result"] },
    { id: "old", icon: "iceberg", name: "Old table", role: "db.orders", job: "What finance reads today. Kept 14 days after the switch so we can go back.", at: [2, 0], cards: ["pyiceberg--upsert"] },
    { id: "new", icon: "iceberg", name: "New table", role: "db.orders_v2", job: "The corrected copy. In our plan the bulk copy writes it first, then only the replay loader and repairs through the same merge rule.", at: [2, 2], cards: ["iceberg--concurrent-writer-retries"] },
    { id: "view", icon: "iceberg", name: "Finance view", role: "query engine", job: "The name finance queries. It reads the old table before the switch and the new table's counted rows after it.", at: [3, 1], cards: ["iceberg--spark-view-replace"] },
  ],
  // The order matters to the router: this one leaves no two wires crossing. The view's edge stays last.
  edges: [
    { from: "db", to: "replica", label: "copies", kind: "control" },
    { from: "batches", to: "replay", kind: "data" },
    { from: "bulk", to: "new", kind: "data" },
    { from: "hourly", to: "batches", kind: "data" },
    { from: "db", to: "hourly", kind: "data" },
    { from: "replica", to: "bulk", kind: "data" },
    { from: "replay", to: "new", kind: "data" },
    { from: "hourly", to: "old", kind: "data" },
    { from: "old", to: "view", kind: "data" },
  ],
};

/** The same board after the switch: only the view's source differs. It is the page's second tab, not in the index. */
export const switched: TopicArch = {
  ...topic,
  slug: "two-year-backfill-switched",
  scale: "The hourly load still feeds the old table for 14 days, so you can go back.",
  edges: [...topic.edges.slice(0, -1), { from: "new", to: "view", kind: "data" }],
};

export default topic;
