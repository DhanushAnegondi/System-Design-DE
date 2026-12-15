import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "idempotent-hourly-orders-load",
  workflow: [
    { icon: "airflow", title: "Airflow passes the hour to load" },
    { icon: "postgres", title: "Extract changed rows, with overlap" },
    { icon: "s3", title: "Stage the extract as a file" },
    { icon: "spark", title: "MERGE into the table by order_id" },
    { icon: "iceberg", title: "Commit; apply only newer changes" },
  ],
  scale:
    "This production design captures from the WAL with DMS. If hourly freshness is enough, an updated_at query can do, with an overlap for late commits and separate handling of hard deletes.",
  nodes: [
    { id: "postgres", icon: "postgres", name: "PostgreSQL", role: "source", job: "The orders API writes orders here. Changes are read from the write-ahead log (WAL).", at: [1, 2], cards: ["postgres--logical-decoding-wal"] },
    { id: "dms", icon: "dms", name: "AWS DMS", role: "managed capture", job: "Writes the existing rows to files, and changes read from the WAL through a replication slot to separate files, including changes made during the load.", at: [1, 1], cards: ["aws--dms-full-load-and-cdc-phases", "aws--dms-postgres-source-logical-slots", "aws--dms-s3-changes-during-full-load", "aws--dms-s3-target-change-files", "aws--dms-s3-full-load-files"] },
    { id: "staging", icon: "s3", name: "Amazon S3", role: "change files", job: "CDC files mark each row I, U or D; set DMS to keep transaction order. The job keeps its input batch for reruns.", at: [2, 1], cards: ["aws--dms-s3-target-change-files", "aws--dms-s3-transaction-order", "aws--dms-s3-full-load-files"] },
    { id: "merge", icon: "spark", name: "Spark merge", role: "upsert", job: "Keeps the latest change per order_id in source order, inserts too. Applies it only if newer than the last applied one. A delete keeps the row, marked deleted with its source position, so a replayed older change cannot bring it back.", at: [3, 1], cards: ["iceberg--spark-merge-one-source-row", "iceberg--spark-merge-rewrites-files"] },
    { id: "table", icon: "iceberg", name: "Iceberg table on S3", role: "current rows", job: "Readers see the table before the commit or after it, never half a load.", at: [4, 1], cards: ["iceberg--commit-atomic-replace"] },
    { id: "airflow", icon: "airflow", name: "Airflow", role: "orchestration", job: "Runs the merge on an hourly data-interval timetable; each run takes the files completed in its interval. Catchup on and one run at a time, so a missed hour still gets its run.", at: [3, 0], cards: ["airflow--data-interval", "airflow--cron-data-interval-timetable", "airflow--bare-cron-trigger-timetable", "airflow--catchup-true-creates-missed", "airflow--max-active-runs-per-dag"] },
    { id: "glue", icon: "glue", name: "AWS Glue Data Catalog", role: "Iceberg catalog", job: "Holds the pointer each commit swaps.", at: [3, 2], cards: ["iceberg--aws-glue-catalog", "iceberg--commit-swaps-metadata-pointer"] },
    { id: "web", icon: "web", name: "Shop web app", role: "shoppers", job: "Shoppers place and change orders here. It calls the orders API.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Orders API", role: "service", job: "In our design, a Lambda function behind an API, or a service. It writes order rows to PostgreSQL.", at: [0, 2], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "postgres", to: "dms", label: "all+CDC", kind: "data" },
    { from: "dms", to: "staging", label: "files", kind: "data" },
    { from: "staging", to: "merge", label: "read", kind: "data" },
    { from: "merge", to: "table", label: "merge", kind: "data" },
    { from: "merge", to: "glue", label: "commit", kind: "control" },
    { from: "glue", to: "table", label: "pointer", kind: "control" },
    { from: "airflow", to: "merge", label: "runs", kind: "schedule" },
    { from: "web", to: "api", label: "request", kind: "data" },
    { from: "api", to: "postgres", label: "write", kind: "data" },
  ],
};

export default topic;
