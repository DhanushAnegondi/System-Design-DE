import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "overwrite-partition-or-table",
  workflow: [
    { icon: "job", title: "A rerun brings the same day again" },
    { icon: "iceberg", title: "Delete that day, append the input" },
    { icon: "iceberg", title: "One pointer swap shows the new rows" },
    { icon: "job", title: "Refuse input older than the rows" },
  ],
  scale:
    "A mid-size choice. Assume 10,000 sensors and one reading a minute: 14,400,000 readings a day. A small team with 1,000 sensors could drop the stream and run a PyIceberg job from a scheduler, queried with Athena.",
  nodes: [
    { id: "collector", icon: "service", name: "Sensor collector", role: "your own service", job: "Writes raw fridge readings to the stream.", at: [0, 0], cards: ["aws--msk-managed-kafka"] },
    { id: "msk", icon: "msk", name: "Amazon MSK", role: "raw readings", job: "Holds the readings until the landing writer reads them.", at: [0, 1], cards: ["aws--msk-managed-kafka"] },
    { id: "landing", icon: "job", name: "Landing writer", role: "job", job: "Reads the stream and writes files per day to the raw landing.", at: [0, 2], cards: ["aws--msk-managed-kafka"] },
    { id: "raw", icon: "s3", name: "Raw landing", role: "files per day", job: "Keeps the raw files as they arrived.", at: [1, 2], cards: ["iceberg--orphan-files-causes"] },
    { id: "extract", icon: "job", name: "Extract job", role: "job", job: "Reads one day of raw files and writes that day's rows, with a new input revision.", at: [2, 2], cards: ["airflow--data-interval"] },
    { id: "input", icon: "s3", name: "Day input", role: "rows of one day", job: "The input one run uses: a day, a revision and its rows, empty if the day has none.", at: [2, 1], cards: ["airflow--data-interval"] },
    { id: "summary", icon: "spark", name: "Summary job", role: "Spark on AWS Glue", job: "Refuses a mixed-day input, and an input older than the day's rows. An emptied day keeps no revision, so an older input then gets through. Commits with INSERT OVERWRITE.", at: [3, 1], cards: ["iceberg--spark-insert-overwrite-atomic", "iceberg--spark-dynamic-overwrite"] },
    { id: "catalog", icon: "iceberg", name: "Iceberg catalog", role: "table pointer", job: "Holds the path of the current table metadata and swaps it when the summary job commits.", at: [3, 0], cards: ["iceberg--commit-atomic-replace"] },
    { id: "airflow", icon: "airflow", name: "Airflow", role: "start signal", job: "Starts the summary job and passes the day from the run's data interval. No rows go through it.", at: [3, 2], cards: ["airflow--data-interval", "airflow--task-idempotent-rerun"] },
    { id: "files", icon: "s3", name: "Table files", role: "data files", job: "The data files the table's snapshots refer to.", at: [4, 1], cards: ["iceberg--orphan-files-causes"] },
    { id: "athena", icon: "athena", name: "Amazon Athena", role: "query engine", job: "Reads the catalog's pointer and the files it names. The reporting API queries through it and changes no table.", at: [5, 1], cards: ["iceberg--readers-consistent-snapshot"] },
    { id: "reportapi", icon: "api", name: "Reporting API", role: "service", job: "In our design, sends the dashboard's query to Athena and returns the result.", at: [5, 2], cards: ["aws--lambda-web-api"] },
    { id: "dashboard", icon: "web", name: "Dashboard web app", role: "reports", job: "Shows readings per sensor and day.", at: [4, 2], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "collector", to: "msk", label: "send", kind: "data" },
    { from: "msk", to: "landing", label: "read", kind: "data" },
    { from: "landing", to: "raw", label: "files", kind: "data" },
    { from: "raw", to: "extract", label: "read", kind: "data" },
    { from: "extract", to: "input", label: "rows", kind: "data" },
    { from: "input", to: "summary", label: "read", kind: "data" },
    { from: "summary", to: "catalog", label: "commit", kind: "control" },
    { from: "summary", to: "files", label: "write", kind: "data" },
    { from: "files", to: "athena", label: "scan", kind: "data" },
    { from: "catalog", to: "athena", label: "pointer", kind: "control" },
    { from: "airflow", to: "summary", label: "start", kind: "schedule" },
    { from: "athena", to: "reportapi", label: "rows", kind: "data" },
    { from: "reportapi", to: "dashboard", label: "reply", kind: "data" },
  ],
};

export default topic;
