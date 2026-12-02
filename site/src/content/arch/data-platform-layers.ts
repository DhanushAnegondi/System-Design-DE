// E1 production board. Our design from content/claims/e1.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "data-platform-layers",
  workflow: [
    { icon: "service", title: "The source lands files and a list" },
    { icon: "airflow", title: "Airflow starts the run" },
    { icon: "spark", title: "Spark writes new files" },
    { icon: "glue", title: "The commit moves the pointer" },
    { icon: "service", title: "Readers query the table" },
  ],
  scale: "A small team whose one database or warehouse already holds the data and serves the readers can keep storage, catalog and compute there and add only a scheduler and a freshness alert.",
  endsOnNodes: true,
  tiers: [
    // The order of the tiers, and of the edges, is what routes with no crossing on both widths.
    { label: "Source", nodes: ["app"] },
    { label: "Storage", nodes: ["s3"] },
    { label: "Orchestration", nodes: ["meta", "airflow"] },
    { label: "Compute", nodes: ["spark"] },
    { label: "Catalog", nodes: ["catalog"] },
    { label: "Consumers", nodes: ["dash"] },
    { label: "Query", nodes: ["engine"] },
    { label: "Watch", nodes: ["check", "alert"] },
  ],
  nodes: [
    { id: "app", icon: "service", name: "Ride service", role: "files, then list", job: "Writes the ride files for a day, then a versioned input list naming them. A list version is never edited; a correction is a new version.", at: [0, 2], cards: ["aws--s3-single-key-atomic"] },
    { id: "meta", icon: "database", name: "Task state database", role: "task record", job: "Airflow's metadata database. It stores the state of tasks, Dags and variables.", at: [0, 0], cards: ["airflow--metadata-database-state"] },
    { id: "airflow", icon: "airflow", name: "Airflow", role: "orchestrator", job: "Decides when work starts and records how it ended. Each run has its day and list version fixed.", at: [1, 0], cards: ["airflow--scheduler-submits-tasks"] },
    { id: "spark", icon: "spark", name: "Spark job", role: "reads and writes", job: "Reads the listed files, writes data and metadata files, then commits. A first nightly task finds days behind their newest list.", at: [1, 1], cards: ["iceberg--spark-overwrite-isolation-level"] },
    { id: "catalog", icon: "glue", name: "Iceberg catalog", role: "AWS Glue", job: "Tracks the current metadata of daily_rides. A commit swaps that pointer from the base version to the new one.", at: [2, 1], cards: ["iceberg--catalog-tracks-current-metadata", "iceberg--commit-swaps-metadata-pointer"] },
    { id: "s3", icon: "s3", name: "Amazon S3", role: "keeps the bytes", job: "Holds the ride files, the input lists and the table's data and metadata files. It has no atomic update across keys.", at: [1, 2], cards: ["aws--s3-no-atomic-across-keys"] },
    { id: "engine", icon: "service", name: "Query engine", role: "SQL query engine", job: "Reads the current metadata from the catalog, then the files. A reader keeps the snapshot it loaded until it refreshes.", at: [3, 2], cards: ["iceberg--reader-uses-loaded-snapshot"] },
    { id: "dash", icon: "web", name: "Dashboards", role: "totals and mark", job: "Asks for totals and each day's provisional or final mark. A day with no row shows not loaded, never 0.", at: [4, 2], cards: ["iceberg--reader-uses-loaded-snapshot"] },
    { id: "check", icon: "job", name: "Freshness check", role: "gaps and lag", job: "Through the query engine, looks for a day with no row or a stored version behind the newest list. Days older than 7 wait for a person.", at: [4, 1], cards: ["airflow--never-read-latest"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Tells a person which day is missing or behind.", at: [5, 1], cards: ["airflow--platform-schedules-workflows"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "s3", to: "engine", kind: "data" },
    { from: "catalog", to: "engine", kind: "control" },
    { from: "engine", to: "dash", kind: "data" },
    { from: "check", to: "alert", kind: "control" },
    { from: "engine", to: "check", kind: "data" },
    { from: "airflow", to: "spark", kind: "schedule" },
    { from: "spark", to: "catalog", kind: "control", label: "commit" },
    { from: "spark", to: "s3", kind: "data", label: "reads, writes" },
    { from: "app", to: "s3", kind: "data", label: "files" },
    { from: "airflow", to: "meta", kind: "control" },
  ],
};

export default topic;
