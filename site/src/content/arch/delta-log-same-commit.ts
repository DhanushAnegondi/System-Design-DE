import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "delta-log-same-commit",
  workflow: [
    { icon: "delta", title: "Write the new Parquet file" },
    { icon: "delta", title: "Add the next log file: add and remove" },
    { icon: "spark", title: "A reader replays the log" },
    { icon: "delta", title: "The old file stays while it is retained" },
    { icon: "delta", title: "VACUUM, when run, deletes it after retention" },
  ],
  nodes: [
    { id: "writer", icon: "spark", name: "Spark", role: "writer and upkeep", job: "Writes data files, then commits a log file. By default on S3, all concurrent writes, upkeep included, must come from one Spark driver.", at: [0, 0], cards: ["delta--spark-and-engine-connectors", "delta--writer-two-phases", "delta--vacuum-default-retention", "delta--s3-single-driver-writes"] },
    { id: "table", icon: "delta", name: "Delta table on S3", role: "files and log", job: "Data files with the _delta_log folder beside them.", at: [1, 0], cards: ["delta--acid-transactions-over-data-lakes", "delta--delta-log-json-entries", "delta--data-files-layout"] },
    { id: "reader", icon: "spark", name: "Spark SQL", role: "reader", job: "Replays the log to find the files in the table now, or at an older version whose log and data files are still kept.", at: [2, 0], cards: ["delta--spark-and-engine-connectors", "delta--time-travel-version-and-timestamp", "delta--checkpoint-complete-replay", "delta--time-travel-needs-log-and-files", "delta--vacuum-data-vs-log-retention"] },
    { id: "airflow", icon: "airflow", name: "Airflow", role: "orchestration", job: "Schedules and monitors the upkeep job.", at: [0, 1], cards: ["airflow--platform-schedules-workflows"] },
  ],
  edges: [
    { from: "writer", to: "table", label: "commit", kind: "data" },
    { from: "table", to: "reader", label: "read", kind: "data" },
    { from: "airflow", to: "writer", label: "runs", kind: "schedule" },
  ],
};

export default topic;
