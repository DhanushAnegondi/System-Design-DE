// G15 production board. Our design from content/claims/g15.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "data-platform-for-new-company",
  workflow: [
    { icon: "api", title: "The rider app's API writes PostgreSQL" },
    { icon: "service", title: "The connector writes bronze every 5 minutes" },
    { icon: "job", title: "The loader task copies the vendors' files to bronze" },
    { icon: "dbt", title: "dbt writes silver and gold, published by a swap" },
    { icon: "web", title: "The dashboard reads OPS and analysts read gold" },
  ],
  scale: "A team of one with one source and a daily report needs a single warehouse account, one scheduled load and no second bucket; a company with a security regime, 30 teams or a regional requirement needs more accounts and a platform team.",
  endsOnNodes: true,
  tiers: [
    { label: "Sources", nodes: ["bucket", "pg", "appapi"] },
    { label: "Load", nodes: ["airflow", "loader", "capture"] },
    { label: "Warehouse", nodes: ["dbt", "tables", "changes"] },
    { label: "Serve", nodes: ["analysts", "dash"] },
  ],
  nodes: [
    { id: "appapi", icon: "api", name: "Rider app API", role: "writes rides", job: "The rider app calls it, and it writes PostgreSQL. The app team owns the app and its database.", at: [0, 3], cards: ["aws--lambda-web-api"] },
    { id: "pg", icon: "postgres", name: "PostgreSQL", role: "on Amazon RDS, assumed", job: "The app's database, assumed to run on Amazon RDS. It restores to a point in time by creating a new instance, and its transaction logs reach S3 every five minutes.", at: [0, 2], cards: ["aws--rds-pitr-new-instance", "aws--rds-logs-every-five-minutes"] },
    { id: "bucket", icon: "s3", name: "Vendor files", role: "S3, versioned, second-region copy",job: "The payment provider and the repair vendor write their daily files here. Versioning keeps earlier versions after a simple delete, and the copy in a second region is replicated from it, with versioning beside it.", at: [0, 1], cards: ["aws--s3-versioning-delete-marker", "aws--s3-simple-delete-inserts-marker", "aws--replication-not-corruption-protection", "aws--s3-rtc-99-9-in-15-minutes"] },
    { id: "capture", icon: "service", name: "Openflow capture service", role: "connector for PostgreSQL", job: "Copies a snapshot of each selected table, then tracks its changes and merges them every 5 minutes. It writes the bronze change tables, and a table without a key replicates only inserts.", at: [1, 2], cards: ["snowflake--openflow-pg-snapshot-then-incremental", "snowflake--openflow-pg-no-key-insert-only", "snowflake--openflow-pg-merge-schedule-continuous"] },
    { id: "airflow", icon: "airflow", name: "Airflow", role: "managed, starts runs", job: "Decides when the loader and the dbt job start and records how each ended. It writes only its own metadata, and a task is written to give the same result on every rerun.", at: [1, 0], cards: ["airflow--platform-schedules-workflows", "aws--mwaa-managed-airflow", "airflow--metadata-database-state"] },
    { id: "loader", icon: "job", name: "Loader task", role: "copies files to bronze", job: "Reads the day's input list, never a folder listing, and copies each file to bronze unchanged. It reaches the bucket with a role and holds no stored key.", at: [1, 1], cards: ["aws--iam-workloads-use-roles", "aws--iam-grant-only-required"] },
    { id: "dbt", icon: "dbt", name: "dbt", role: "builds silver and gold", job: "Runs as the TRANSFORMER role: reads bronze, the connector's change tables included, and is the only writer of silver and gold in prod. A target in its profile separates the environments.", at: [2, 0], cards: ["dbt--targets-separate-environments", "dbt--targets-schemas-recommended"] },
    { id: "tables", icon: "snowflake", name: "Snowflake PROD tables", role: "bronze files, silver, gold", job: "The same database holds the bronze tables of the vendors' files, silver and gold. Enterprise Edition gives masking policies and Time Travel beyond one day, and each team's queries run on its own warehouse.", at: [2, 1], cards: ["snowflake--masking-enterprise", "snowflake--time-travel-enterprise-90-days", "snowflake--warehouse-independent-compute"] },
    { id: "changes", icon: "snowflake", name: "Snowflake change tables", role: "bronze, the connector's", job: "The connector writes the app's tables here, in the PROD database beside the other bronze tables, and the OPS views read them, and dbt reads them for silver. The journal tables are retained and grow.", at: [2, 2], cards: ["snowflake--openflow-pg-journal-retained"] },
    { id: "dash", icon: "web", name: "Operations dashboard app", role: "reads the OPS views", job: "Reads the OPS views over the connector's tables on its own warehouse, at most one merge interval behind. It writes nothing.", at: [3, 2], cards: ["snowflake--warehouse-independent-compute", "snowflake--roles-aligned-business-functions"] },
    { id: "analysts", icon: "person", name: "Finance and analysts", role: "read gold", job: "Query gold through read roles, with the rider email masked. Access History records who read which column.", at: [3, 1], cards: ["snowflake--access-history-enterprise", "snowflake--dynamic-masking-at-query-time"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "appapi", to: "pg", kind: "data", label: "writes" },
    { from: "bucket", to: "loader", kind: "data", label: "files" },
    { from: "pg", to: "capture", kind: "data", label: "log" },
    { from: "airflow", to: "loader", kind: "control", label: "starts" },
    { from: "airflow", to: "dbt", kind: "control", label: "starts" },
    { from: "capture", to: "changes", kind: "data", label: "writes" },
    { from: "loader", to: "tables", kind: "data", label: "copies" },
    { from: "dbt", to: "tables", kind: "data", label: "builds" },
    { from: "changes", to: "dash", kind: "data", label: "OPS" },
    { from: "tables", to: "analysts", kind: "data", label: "gold" },
  ],
};

export default topic;
