// F2 production board. Our design from content/claims/f2.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "medallion-lakehouse",
  workflow: [
    { icon: "s3", title: "The API writes ride files to object storage" },
    { icon: "delta", title: "Bronze keeps every row with its file path" },
    { icon: "job", title: "Silver quarantines a failing row" },
    { icon: "job", title: "The gate holds a day with too many" },
    { icon: "delta", title: "Gold publishes the day's figure" },
  ],
  scale: "A small team can run the gate check by hand and read the quarantine count each day. What it should not skip is the file path on every row: a trace needs it.",
  endsOnNodes: true,
  tiers: [
    { label: "App", nodes: ["api"] },
    { label: "Bronze", nodes: ["raw", "ingest", "bronze"] },
    { label: "Silver", nodes: ["gate", "checked", "silver"] },
    { label: "Gold", nodes: ["gold", "daily"] },
    { label: "Serve", nodes: ["dash"] },
  ],
  nodes: [
    { id: "api", icon: "api", name: "Ride API", role: "the source", job: "Writes one folder of ride files for each ride day to object storage, in the formats bronze keeps as they arrive.", at: [0, 0], cards: ["databricks--bronze-raw-state-appended"] },
    { id: "raw", icon: "s3", name: "Raw ride files on S3", role: "as the API wrote them", job: "A trace ends by opening one of these files, so they are kept as long as bronze rows can be traced.", at: [1, 0], cards: ["databricks--medallion-bronze-reprocessing-auditing"] },
    { id: "ingest", icon: "job", name: "Ingest job", role: "only writer of bronze", job: "Loads each file once with an insert-only merge keyed by file path, in one commit, and refuses a known path whose size or modification time differs. The only writer of bronze.", at: [1, 1], cards: ["delta--conflicting-write-fails", "databricks--file-metadata-fields"] },
    { id: "bronze", icon: "delta", name: "Bronze table", role: "raw rows", job: "Holds every row as it arrived, fields loose, with its file path. The ingest job is the only writer of bronze.", at: [1, 2], cards: ["databricks--bronze-loose-types-guard", "databricks--medallion-bronze-minimal-validation"] },
    { id: "silver", icon: "job", name: "Silver job", role: "only writer of rides_checked", job: "Reads bronze at one version, merges copies, applies the row rules and writes valid and quarantined rows in one commit. The only writer of rides_checked.", at: [2, 2], cards: ["databricks--silver-operations-list", "databricks--silver-not-from-ingestion"] },
    { id: "checked", icon: "delta", name: "rides_checked table", role: "valid and quarantined", job: "One table with a flag and a reason column, and a valid view and an invalid view over it. Only the silver job writes it.", at: [2, 1], cards: ["databricks--expectation-quarantine-one-table-two-views", "databricks--silver-keeps-record-level"] },
    { id: "gate", icon: "job", name: "Gate check", role: "run by the orchestrator", job: "Run by the orchestrator between silver and gold. Compares the quarantined share with the 2% limit and writes a gate record: day, silver version, passed or held.", at: [2, 0], cards: ["databricks--expectation-split-pipelines-to-hold", "databricks--expectation-validation-table-no-gate"] },
    { id: "gold", icon: "job", name: "Gold job", role: "only writer of daily_revenue", job: "Builds from a silver version with a passed record, checks its row, then replaces the day in one commit. The only writer of daily_revenue.", at: [3, 1], cards: ["databricks--medallion-gold-aggregated", "delta--conflicting-write-fails"] },
    { id: "daily", icon: "delta", name: "daily_revenue table", role: "one row per ride day", job: "Rides, revenue, a status of provisional or final, and the versions it was built from. A day with no row reads not loaded, never 0.", at: [3, 2], cards: ["databricks--medallion-gold-aggregated", "databricks--medallion-gold-history-stays-silver"] },
    { id: "dash", icon: "web", name: "Dashboard app", role: "reads gold", job: "Shows the day's figure and reads only daily_revenue. Bronze is not for analysts.", at: [4, 2], cards: ["databricks--bronze-not-for-analysts", "databricks--medallion-gold-aggregated"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "api", to: "raw", kind: "data", label: "writes" },
    { from: "raw", to: "ingest", kind: "data", label: "reads" },
    { from: "ingest", to: "bronze", kind: "data", label: "writes" },
    { from: "bronze", to: "silver", kind: "data", label: "reads" },
    { from: "silver", to: "checked", kind: "data", label: "writes" },
    { from: "checked", to: "gate", kind: "data", label: "reads" },
    { from: "checked", to: "gold", kind: "data", label: "reads" },
    { from: "gate", to: "gold", kind: "control", label: "passed" },
    { from: "gold", to: "daily", kind: "data", label: "writes" },
    { from: "daily", to: "dash", kind: "data", label: "reads" },
  ],
};

export default topic;
