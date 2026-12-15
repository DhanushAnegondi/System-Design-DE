// B9 production board. Our design from content/claims/b9.md; the run covers the source, the slot, the consumer and the
// merge, not the change log table, the lake table or the alerting.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "log-based-cdc",
  workflow: [
    { icon: "postgres", title: "Each commit is written to the WAL" },
    { icon: "python", title: "A consumer decodes the slot's pgoutput stream, one row per change" },
    { icon: "store", title: "Each batch commits to a change log, then the slot advances" },
    { icon: "job", title: "The merge fills each 'u', then applies each key's newest change by commit LSN" },
    { icon: "iceberg", title: "Readers query the current table" },
  ],
  scale: "A small team can run one consumer and merge every few minutes, but alert on the slot from day one: a slot that stops advancing fills the source's disk while the consumer looks healthy.",
  endsOnNodes: true,
  tiers: [
    { label: "Source", nodes: ["app", "pg", "check"] },
    { label: "Capture", nodes: ["consumer", "log"] },
    { label: "Lake", nodes: ["merge", "table"] },
    { label: "Readers", nodes: ["readers"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Shop app", role: "writes orders", job: "Inserts, updates and deletes orders in PostgreSQL. It knows nothing about the capture.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "pg", icon: "postgres", name: "Orders database", role: "WAL, publication, slot", job: "wal_level logical (in PostgreSQL 19, replica is enough once a logical slot exists), a publication for the tables it reads and one slot per consumer, created with failover on if a standby can be promoted. max_slot_wal_keep_size caps what a stuck slot may hold.", at: [1, 1], cards: ["postgres--logical-decoding-wal-level", "postgres--max-slot-wal-keep-size-removal", "postgres--failover-slot-sync"] },
    { id: "consumer", icon: "python", name: "Change consumer", role: "peek, decode, advance", job: "Streams the slot with START_REPLICATION, or peeks it in bounded batches, decodes each transaction, writes the batch and only then confirms. Stops on any message kind it cannot handle. Writes a heartbeat every second.", at: [2, 1], cards: ["postgres--start-replication-logical", "postgres--logical-peek-upto-nchanges", "postgres--replication-slot-advance"] },
    { id: "log", icon: "store", name: "Raw changes table", role: "one row per change", job: "Every decoded change with its commit LSN, kept so a merge can be rerun from any batch.", at: [3, 1], cards: ["postgres--logicalrep-begin-commit-lsn"] },
    { id: "merge", icon: "job", name: "Merge job", role: "dedupes by commit LSN", job: "Fills each unchanged TOAST column from the last value it knows, keeps the last change per key, skips any change at or below the commit LSN stored for that key, and flags deletes, old keys and truncated rows.", at: [4, 1], cards: ["postgres--logical-client-handles-repeats", "postgres--logical-unchanged-toast-not-sent", "postgres--logicalrep-truncate-message"] },
    { id: "table", icon: "iceberg", name: "Orders table", role: "current rows, with commit LSN", job: "One row per order, with a deleted flag and the commit LSN of the change that wrote it.", at: [5, 1], cards: ["postgres--lsn-increases-monotonically"] },
    { id: "check", icon: "alert", name: "Slot check", role: "pages on growth", job: "Reads pg_replication_slots every minute and pages when retained WAL or safe_wal_size crosses a limit, or wal_status is unreserved or lost. extended only means more than max_wal_size is held.", at: [1, 2], cards: ["postgres--slot-wal-status-values", "postgres--slot-wal-status-extended", "postgres--slot-safe-wal-size"] },
    { id: "readers", icon: "web", name: "Dashboards", role: "read the table", job: "Query the orders table, filtering out deleted rows.", at: [6, 1], cards: ["aws--lambda-web-api"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "pg", kind: "data" },
    { from: "pg", to: "consumer", kind: "data" },
    { from: "consumer", to: "log", kind: "data" },
    { from: "log", to: "merge", kind: "data" },
    { from: "merge", to: "table", kind: "data" },
    { from: "table", to: "readers", kind: "data" },
    { from: "pg", to: "check", kind: "control" },
  ],
};

export default topic;
