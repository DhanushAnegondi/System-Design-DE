import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "source-target-reconciliation",
  workflow: [
    { icon: "postgres", title: "Keep the source rows of one load" },
    { icon: "iceberg", title: "Read the snapshot that load committed" },
    { icon: "spark", title: "Compare counts and sums" },
    { icon: "spark", title: "Compare keys in both directions" },
    { icon: "spark", title: "Compare whole rows, copies included" },
  ],
  nodes: [
    { id: "postgres", icon: "postgres", name: "PostgreSQL", role: "source", job: "The load keeps its source rows, so later writes do not change what is compared.", at: [0, 0], cards: ["spark--jdbc-reads-databases"] },
    { id: "spark", icon: "spark", name: "Spark", role: "the check", job: "Reads those rows over JDBC and the table snapshot that load committed (VERSION AS OF), then compares them.", at: [1, 0], cards: ["spark--jdbc-reads-databases", "iceberg--spark-reads-by-catalog-name", "iceberg--time-travel-spark-sql", "spark--set-operations-all-keeps-duplicates"] },
    { id: "table", icon: "iceberg", name: "Iceberg table on S3", role: "target", job: "What readers actually query, whatever the load job reported.", at: [2, 0], cards: ["iceberg--s3fileio-writes-s3"] },
    { id: "airflow", icon: "airflow", name: "Airflow", role: "orchestration", job: "In this DAG the check is the last task, after the load succeeds, so a failed check fails the run.", at: [1, 1], cards: ["airflow--platform-schedules-workflows", "airflow--dag-run-leaf-state"] },
    { id: "web", icon: "web", name: "Shop web app", role: "shoppers", job: "Shoppers place and change orders here. It calls the orders API.", at: [0, 2], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Orders API", role: "service", job: "In our design, a Lambda function behind an API, or a service. It writes order rows to PostgreSQL.", at: [0, 1], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "postgres", to: "spark", label: "rows", kind: "data" },
    { from: "table", to: "spark", label: "rows", kind: "data" },
    { from: "airflow", to: "spark", label: "runs", kind: "schedule" },
    { from: "web", to: "api", label: "request", kind: "data" },
    { from: "api", to: "postgres", label: "write", kind: "data" },
  ],
};

export default topic;
