// F5 production board. Our design from content/claims/f5.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "batch-elt-warehouse",
  workflow: [
    { icon: "s3", title: "The export job writes 24 files, then the manifest" },
    { icon: "snowflake", title: "COPY loads exactly the manifest's files into raw" },
    { icon: "dbt", title: "dbt builds and tests in a clone of the live schema" },
    { icon: "snowflake", title: "One schema swap publishes the batch" },
    { icon: "web", title: "Readers see the old batch or the new one" },
  ],
  scale: "One model that readers read alone, with no test gate, can be built in place: a reader sees one whole table, so the clone and the swap add nothing.",
  endsOnNodes: true,
  tiers: [
    { label: "App", nodes: ["app", "api", "pg"] },
    { label: "Landing", nodes: ["export", "files"] },
    { label: "Load", nodes: ["load", "raw"] },
    { label: "Build and swap", nodes: ["build", "publish", "live"] },
    { label: "Serve", nodes: ["dash", "finance"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Rider app", role: "starts and ends rides", job: "Calls the API when a rider starts a ride, ends it and pays. It writes no table itself.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Rides API", role: "writes rides", job: "The web API the rider app calls. It writes each ride to the rides table in PostgreSQL and nothing in the warehouse.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "pg", icon: "postgres", name: "Rides database", role: "PostgreSQL source", job: "Holds the rides table. The API writes it, and the nightly export reads the day's finished rides from it.", at: [0, 2], cards: ["postgres--copy-query-result"] },
    { id: "export", icon: "job", name: "Nightly export job", role: "ours, writes files", job: "Writes the day's finished rides as 24 hourly files, then the manifest with each file's name and row count. It writes nothing else.", at: [1, 2], cards: ["postgres--copy-query-result"] },
    { id: "files", icon: "s3", name: "Ride files and manifest on S3", role: "landing folder", job: "The 24 files of one batch and the manifest written last. No write covers several files, so the manifest is the closed list.", at: [1, 1], cards: ["aws--s3-no-atomic-across-keys", "snowflake--bulk-copy-from-files"] },
    { id: "load", icon: "snowflake", name: "Load task", role: "COPY with FILES", job: "Runs COPY with exactly the files the manifest names and compares the rows loaded with its count. The only writer of raw and batch_log's new rows.", at: [2, 1], cards: ["snowflake--copy-files-max-1000", "snowflake--copy-abort-missing-file"] },
    { id: "raw", icon: "snowflake", name: "Raw ride tables", role: "rows as the files carry them", job: "Permanent tables with each row's file name and row number. A failed or replaced batch's rows stay here and are never read.", at: [2, 0], cards: ["snowflake--staged-file-row-number", "snowflake--copy-load-status-prevents-reload"] },
    { id: "build", icon: "dbt", name: "dbt build task", role: "builds and tests", job: "Runs dbt build on its own warehouse into the build schema, a clone of the live schema, with batch_info last. It writes only the build schema.", at: [3, 0], cards: ["dbt--build-dag-order", "snowflake--clone-independent-of-source"] },
    { id: "publish", icon: "snowflake", name: "Publish task", role: "checks, then swaps", job: "Checks the grants and the build schema's batch_info, then swaps the two schemas. Its swap is the only write to the live schema.", at: [3, 1], cards: ["snowflake--alter-schema-swap-with", "snowflake--schema-clone-child-grants"] },
    { id: "live", icon: "snowflake", name: "Live analytics tables", role: "the schema readers query", job: "fct_rides, daily_revenue and batch_info, all from one batch, as tables and never views. Nobody edits them by hand.", at: [3, 2], cards: ["snowflake--alter-schema-swap-with", "snowflake--rename-references-not-updated"] },
    { id: "dash", icon: "api", name: "Dashboard API", role: "rides and revenue per station", job: "Reads the live schema on its own warehouse and shows the batch id from batch_info. It reloads when the three tile queries return different batches.", at: [4, 1], cards: ["snowflake--read-committed-statement-view", "snowflake--warehouse-independent-compute"] },
    { id: "finance", icon: "job", name: "Finance daily job", role: "closed days", job: "Sums revenue for a day from the live schema and stores the batch it read, so a nightly check can reopen that day.", at: [4, 2], cards: ["snowflake--read-committed-statement-view"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "api", kind: "data", label: "calls" },
    { from: "api", to: "pg", kind: "data", label: "writes" },
    { from: "pg", to: "export", kind: "data", label: "reads" },
    { from: "export", to: "files", kind: "data", label: "writes" },
    { from: "files", to: "load", kind: "data", label: "reads" },
    { from: "load", to: "raw", kind: "data", label: "writes" },
    { from: "raw", to: "build", kind: "data", label: "reads" },
    { from: "build", to: "publish", kind: "control", label: "gates" },
    { from: "publish", to: "live", kind: "data", label: "swaps" },
    { from: "live", to: "dash", kind: "data" },
    { from: "live", to: "finance", kind: "data" },
  ],
};

export default topic;
