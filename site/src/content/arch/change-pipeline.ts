// The modeling boards' shared path from an application's Postgres to warehouse tables, every writer named.
// Row 0 runs left to right and row 1 comes back; an app node, where a topic has one, sits left of PostgreSQL.
import type { ArchEdge, ArchNode } from "./types";

type Words = {
  /** PostgreSQL's job on this board. */
  source: string;
  /** What dbt does after applying the changes to current copies. */
  builds: string;
  /** The warehouse node's role and job. */
  tables: { role: string; job: string };
  /** What the dashboard shows. Given only where readers see the tables through a web app. */
  report?: string;
};

export const changePipeline = ({ source, builds, tables, report }: Words): { nodes: ArchNode[]; edges: ArchEdge[] } => {
  const nodes: ArchNode[] = [
    { id: "postgres", icon: "postgres", name: "PostgreSQL", role: "source database", job: source, at: [1, 0], cards: ["postgres--logical-decoding-wal", "aws--dms-postgres-source-logical-slots"] },
    { id: "dms", icon: "dms", name: "AWS DMS", role: "change capture", job: "Copies the existing rows, then writes ongoing changes as files, each row marked with how it changed.", at: [2, 0], cards: ["aws--dms-full-load-and-cdc-phases", "aws--dms-s3-target-change-files"] },
    { id: "raw", icon: "s3", name: "Amazon S3", role: "raw files", job: "Keeps the change files as they arrived.", at: [3, 0], cards: ["aws--dms-s3-target-change-files"] },
    { id: "copy", icon: "snowflake", name: "COPY INTO", role: "ingestion step", job: "Airflow starts this Snowflake COPY command, which loads the new files' rows into the change table.", at: [3, 1], cards: ["snowflake--bulk-copy-from-files"] },
    { id: "landed", icon: "snowflake", name: "Change table", role: "landed rows", job: "A Snowflake table of the loaded change rows, before any is applied.", at: [2, 1], cards: ["snowflake--bulk-copy-from-files"] },
    { id: "dbt", icon: "dbt", name: "dbt", role: "apply and build", job: `In our design, reads the landed changes and applies each insert, update and delete by key, in change order, to current copies. ${builds}`, at: [1, 1], cards: ["dbt--snapshots-scd2"] },
    { id: "warehouse", icon: "snowflake", name: "Snowflake", role: tables.role, job: tables.job, at: [0, 1], cards: ["snowflake--bulk-copy-from-files"] },
    { id: "airflow", icon: "airflow", name: "Airflow", role: "schedule", job: "Starts the COPY INTO step, then the dbt job, and the checks after them.", at: [2, 2], cards: ["airflow--data-interval"] },
  ];
  const edges: ArchEdge[] = [
    { from: "postgres", to: "dms", label: "WAL", kind: "data" },
    { from: "dms", to: "raw", label: "files", kind: "data" },
    { from: "raw", to: "copy", label: "files", kind: "data" },
    { from: "copy", to: "landed", label: "append", kind: "data" },
    { from: "landed", to: "dbt", label: "read", kind: "data" },
    { from: "dbt", to: "warehouse", label: "apply", kind: "data" },
    { from: "airflow", to: "copy", label: "run", kind: "schedule" },
    { from: "airflow", to: "dbt", label: "run", kind: "schedule" },
  ];
  if (report) {
    // Two columns to the right, so the reading side fits at the end of the second row.
    for (const node of nodes) node.at = [node.at[0] + 2, node.at[1]];
    nodes.push(
      { id: "reportapi", icon: "api", name: "Reporting API", role: "service", job: "In our design, runs the readers' queries on Snowflake and sends the results to the dashboard.", at: [1, 1], cards: ["aws--lambda-web-api"] },
      { id: "dashboard", icon: "web", name: "Dashboard web app", role: "readers", job: report, at: [0, 1], cards: ["aws--lambda-web-api"] },
    );
    edges.push({ from: "warehouse", to: "reportapi", label: "rows", kind: "data" }, { from: "reportapi", to: "dashboard", label: "reply", kind: "data" });
  }
  return { nodes, edges };
};
