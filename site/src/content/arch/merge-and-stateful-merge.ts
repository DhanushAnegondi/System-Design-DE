import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "merge-and-stateful-merge",
  workflow: [
    { icon: "service", title: "Changes arrive with a version" },
    { icon: "postgres", title: "Merge only what is newer" },
    { icon: "postgres", title: "Save what the run overwrote" },
    { icon: "postgres", title: "Undo newest first, then reapply" },
  ],
  scale:
    "Assume 2,000 stores, 500,000 changed keys an hour: about 139 a second, the mid-size Delta row. A 200-store team needs only the PostgreSQL row, about 14 a second. One writer each; applies stay paused until a recovery's replay ends. Table formats undo a whole table state, not one run's rows.",
  nodes: [
    { id: "collector", icon: "service", name: "Feed collector", role: "your own service", job: "Writes each store's raw changes, with their source version, to the change topic.", at: [0, 2], cards: ["aws--msk-managed-kafka"] },
    { id: "msk", icon: "msk", name: "Amazon MSK", role: "change topic", job: "Holds the changes until the landing job reads them.", at: [0, 1], cards: ["aws--msk-managed-kafka"] },
    { id: "landing", icon: "job", name: "Landing job", role: "job", job: "Reads the topic and writes each batch with a batch ID.", at: [1, 1], cards: ["aws--msk-managed-kafka"] },
    { id: "batch", icon: "store", name: "Raw batch", role: "kept for replay", job: "The input rows of one batch, kept so a recovery can apply them again.", at: [2, 1], cards: ["delta--restore-earlier-state"] },
    { id: "apply", icon: "postgres", name: "PostgreSQL apply", role: "scheduled job", job: "One writer. In one transaction it writes stock rows, before-images, outcomes and the run record.", at: [2, 2], cards: ["postgres--pg16-merge-conditional", "postgres--pg16-transaction-atomic"] },
    { id: "stock", icon: "postgres", name: "Stock and runs", role: "PostgreSQL tables", job: "Current stock, run records and before-images. The stock API only reads.", at: [4, 2], cards: ["postgres--pg16-partial-unique-index"] },
    { id: "undo", icon: "job", name: "PostgreSQL undo", role: "started by a person", job: "Reads the chosen run and its before-images, restores or deletes stock rows and marks the run undone.", at: [5, 2], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "delta-merge", icon: "spark", name: "Delta merge", role: "Spark job", job: "Reads the batch, writes data files, then commits them to the Delta log.", at: [2, 0], cards: ["delta--merge-multiple-source-rows"] },
    { id: "delta", icon: "delta", name: "Delta table", role: "files and log", job: "Stock as a Delta table on object storage.", at: [1, 0], cards: ["delta--restore-earlier-state"] },
    { id: "restore", icon: "job", name: "RESTORE job", role: "whole table state", job: "Commits a new log version that returns the table to an earlier state. Later changes must be applied again.", at: [0, 0], cards: ["delta--restore-earlier-state", "delta--restore-downstream-duplicates"] },
    { id: "ice-merge", icon: "spark", name: "Iceberg merge", role: "Spark job", job: "Reads the batch, writes data files, then commits metadata through the REST catalog.", at: [3, 0], cards: ["iceberg--spark-merge-one-source-row"] },
    { id: "iceberg", icon: "iceberg", name: "Iceberg table", role: "REST catalog", job: "Stock as an Iceberg table; the catalog names the current snapshot.", at: [4, 0], cards: ["iceberg--commit-atomic-replace"] },
    { id: "rollback", icon: "job", name: "Rollback job", role: "whole table state", job: "Asks the catalog to publish an earlier ancestor snapshot that has not been expired.", at: [5, 0], cards: ["iceberg--spark-rollback-to-snapshot"] },
    { id: "stockapi", icon: "api", name: "Stock API", role: "service", job: "In our design, reads current stock from PostgreSQL, leaving out rows marked deleted. No cache, so an undo shows on the next read.", at: [4, 1], cards: ["aws--lambda-web-api"] },
    { id: "storeweb", icon: "web", name: "Store web app", role: "store staff", job: "Shows the stock the stock API sends back.", at: [5, 1], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "collector", to: "msk", label: "send", kind: "data" },
    { from: "msk", to: "landing", label: "read", kind: "data" },
    { from: "landing", to: "batch", label: "write", kind: "data" },
    { from: "batch", to: "apply", label: "read", kind: "data" },
    { from: "apply", to: "stock", label: "write", kind: "data" },
    { from: "undo", to: "stock", label: "undo", kind: "control" },
    { from: "batch", to: "delta-merge", label: "read", kind: "data" },
    { from: "delta-merge", to: "delta", label: "commit", kind: "data" },
    { from: "restore", to: "delta", label: "undo", kind: "control" },
    { from: "batch", to: "ice-merge", label: "read", kind: "data" },
    { from: "ice-merge", to: "iceberg", label: "commit", kind: "data" },
    { from: "rollback", to: "iceberg", label: "undo", kind: "control" },
    { from: "stock", to: "stockapi", label: "read", kind: "data" },
    { from: "stockapi", to: "storeweb", label: "reply", kind: "data" },
  ],
};

export default topic;
