// J2 production board. Our design from content/claims/j2.md; the flow is not run as drawn.
import type { ArchNode, TopicArch } from "./types";

const topic: TopicArch = {
  slug: "warehouse-migration-cutover",
  workflow: [
    { icon: "store", title: "The export job writes one batch, the manifest last" },
    { icon: "snowflake", title: "Both sides build the same batch every night" },
    { icon: "job", title: "The reconcile job compares them on one snapshot each" },
    { icon: "service", title: "The cutover tool moves one pointer after the gate" },
    { icon: "api", title: "The dashboard API answers from the side the pointer names" },
  ],
  scale: "A team that can take its dashboards down for a night, with a wrong number fixed by morning, can test on a copy and cut over once: the dual-run costs a warm old instance for weeks.",
  endsOnNodes: true,
  tiers: [
    { label: "Switch", nodes: ["cutover", "api", "dash"] },
    { label: "App", nodes: ["orders", "shopdb", "files"] },
    { label: "Sides", nodes: ["old", "recon", "new"] },
  ],
  nodes: [
    { id: "orders", icon: "service", name: "Orders service", role: "takes the shop's orders", job: "Takes the shop's orders and writes them to the shop database. It writes nothing of the migration's.", at: [0, 1], cards: ["postgres--read-committed-is-default"] },
    { id: "shopdb", icon: "postgres", name: "Shop database", role: "orders and the pointer", job: "Holds the orders and the pointer row serving_source, with cutover_log and accepted_differences. The orders service and the cutover tool are its only writers.", at: [1, 1], cards: ["postgres--pg16-where-reevaluated", "postgres--read-committed-is-default", "postgres--pg19-read-committed-updater-waits", "postgres--pg16-unique-constraint", "postgres--pg16-transaction-atomic"] },
    { id: "cutover", icon: "service", name: "Cutover tool", role: "moves and logs the pointer", job: "Reads the latest compare rows in the recon schema, changes the pointer with one guarded UPDATE of one row and writes the cutover_log row in the same transaction. It refuses while a nightly run is active, the sides are on different batches or pointer reads are failing.", at: [1, 0], cards: ["postgres--pg16-where-reevaluated", "postgres--pg16-unique-constraint"] },
    { id: "files", icon: "store", name: "Batch files and export job", role: "one closed batch a night", job: "Airflow starts the export job at 00:30. It reads the shop database and writes one night's 24 hourly files, then the manifest last. It is the only writer of the batch files.", at: [2, 1], cards: ["postgres--copy-query-result", "postgres--copy-formats", "snowflake--copy-files-max-1000", "snowflake--copy-abort-missing-file", "snowflake--file-size-100-250mb"] },
    { id: "old", icon: "postgres", name: "Old reporting job", role: "PostgreSQL reporting tables", job: "Airflow starts it at 01:00. It reads the batch files, rebuilds the three reporting tables and writes its batch_log row in one transaction. Its database is what the compare and the API read while the pointer says postgres.", at: [1, 2], cards: ["airflow--task-idempotent-rerun", "airflow--paused-dag-no-schedule", "airflow--paused-running-tasks-complete", "airflow--catchup-true-creates-missed", "airflow--catchup-on-reenable", "airflow--depends-on-past", "postgres--pg-dump-consistent-export"] },
    { id: "new", icon: "snowflake", name: "Snowflake dbt job", role: "builds, tests and swaps", job: "Airflow starts it at 01:00. It loads exactly the files the manifest names, builds in a clone of the live schema, tests it and publishes by one swap. It is the only writer of the live schema.", at: [3, 2], cards: ["snowflake--bulk-copy-from-files", "snowflake--clone-independent-of-source", "snowflake--alter-schema-swap-with", "dbt--snowflake-incremental-merge-default", "dbt--incremental-unique-key-updates", "snowflake--merge-multiple-source-error", "dbt--incremental-full-refresh-rebuilds", "snowflake--dbt-projects-schedule-tasks"] },
    { id: "recon", icon: "job", name: "Reconcile job", role: "compares the two sides", job: "Airflow starts it at 03:00. It reads each side once on one snapshot, keeps a result only if every read shows the batch and one publish id, and writes whole result rows to the recon schema in Snowflake. It writes neither side's reporting tables.", at: [2, 2], cards: ["postgres--pg16-repeatable-read-one-snapshot", "snowflake--read-committed-statement-view", "snowflake--autocommit-statement-atomic", "postgres--sum-of-no-rows-is-null"] },
    { id: "api", icon: "api", name: "Dashboard API", role: "reads the pointer", job: "Reads the pointer at the start of every request and answers the whole request from that side, with the source and the batch on each response. It writes only its request log.", at: [3, 0], cards: ["snowflake--warehouse-cache-dropped-on-suspend", "snowflake--auto-suspend-default-600", "snowflake--warehouse-xsmall-one-credit"] },
    { id: "dash", icon: "web", name: "Dashboards", role: "show the tiles", job: "Refresh every 60 seconds with one API call for a page, so a page never mixes the two sides. They write nothing.", at: [2, 0], cards: ["snowflake--auto-suspend-default-600"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "orders", to: "shopdb", kind: "data", label: "writes" },
    { from: "shopdb", to: "files", kind: "data", label: "export" },
    { from: "files", to: "old", kind: "data", label: "batch" },
    { from: "files", to: "new", kind: "data", label: "batch" },
    { from: "old", to: "recon", kind: "data", label: "totals" },
    { from: "new", to: "recon", kind: "data", label: "totals" },
    { from: "cutover", to: "shopdb", kind: "data" },
    { from: "api", to: "dash", kind: "data", label: "tiles" },
  ],
};

const part = (id: string, at: ArchNode["at"]): ArchNode => ({ ...topic.nodes.find((n) => n.id === id)!, at });

/** How the readers switch, as the deck's third board: a tree, so no wire crosses and each head into the API has its own side. Not in the index. */
export const switchBoard: TopicArch = {
  ...topic,
  slug: "warehouse-migration-cutover-switch",
  scale: undefined,
  tiers: [{ label: "Switch", nodes: ["cutover", "shopdb"] }, { label: "Read", nodes: ["old", "api", "new"] }, { nodes: ["dash"] }],
  nodes: [
    part("cutover", [0, 0]),
    part("shopdb", [1, 0]),
    { id: "old", icon: "postgres", name: "Old reporting tables", role: "answer while postgres", job: "The three reporting tables and batch_log, written by the old job in one transaction. The API reads them while the pointer says postgres.", at: [0, 1], cards: ["postgres--pg16-transaction-atomic"] },
    part("api", [1, 1]),
    { id: "new", icon: "snowflake", name: "Snowflake", role: "answers while snowflake", job: "The live schema, changed only by the publish swap. The API reads it while the pointer says snowflake, so a request sees one batch.", at: [2, 1], cards: ["snowflake--alter-schema-swap-with", "snowflake--read-committed-statement-view"] },
    part("dash", [1, 2]),
  ],
  edges: [
    { from: "cutover", to: "shopdb", kind: "data", label: "sets" },
    { from: "shopdb", to: "api", kind: "data" },
    { from: "old", to: "api", kind: "data", label: "reads" },
    { from: "new", to: "api", kind: "data", label: "reads" },
    { from: "api", to: "dash", kind: "data", label: "tiles" },
  ],
};

export default topic;

