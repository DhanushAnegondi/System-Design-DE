import type { TopicArch } from "./types";

// The method page has no production board; this drives its hover preview: the steps, then the worked sketch.
const topic: TopicArch = {
  slug: "interview-method",
  workflow: [
    { icon: "person", title: "Needs and size" },
    { icon: "service", title: "Flow" },
    { icon: "database", title: "Model and storage" },
    { icon: "alert", title: "Quality, failure and reruns" },
    { icon: "job", title: "Zoom where it is asked" },
  ],
  nodes: [
    { id: "sensors", icon: "device", name: "Fridge sensors", role: "source", job: "Send one reading per fridge, keyed by fridge.", at: [0, 0], cards: ["kafka--same-key-same-partition"] },
    { id: "kafka", icon: "kafka", name: "Kafka", role: "stream", job: "Keeps the readings so both paths, and a replay, can read them.", at: [1, 0], cards: ["kafka--events-decoupled-durable-replay", "kafka--consumer-rewind-offset"] },
    { id: "flink", icon: "flink", name: "Flink", role: "alert rule", job: "Reads the stream and raises the warm-fridge alert.", at: [2, 0], cards: ["flink--kafka-connector-reads-writes"] },
    { id: "writer", icon: "flink", name: "Flink", role: "table writer", job: "Upserts on fridge and reading time; commits after a checkpoint. A failed commit needs its own alarm.", at: [1, 1], cards: ["flink--kafka-connector-reads-writes", "iceberg--flink-commit-after-checkpoint", "iceberg--flink-commit-can-fail", "iceberg--flink-upsert-primary-key", "iceberg--flink-upsert-partition-equality"] },
    { id: "table", icon: "iceberg", name: "Iceberg on S3", role: "readings", job: "Holds every reading, partitioned by day.", at: [2, 1], cards: ["iceberg--hidden-partitioning-transforms", "iceberg--s3fileio-writes-s3"] },
    { id: "report", icon: "airflow", name: "Airflow", role: "morning report", job: "Schedules the temperature excursion report over the stored readings.", at: [3, 1], cards: ["airflow--platform-schedules-workflows"] },
  ],
  edges: [
    { from: "sensors", to: "kafka", label: "send", kind: "data" },
    { from: "kafka", to: "flink", label: "read", kind: "data" },
    { from: "kafka", to: "writer", label: "read", kind: "data" },
    { from: "writer", to: "table", label: "commit", kind: "data" },
    { from: "report", to: "table", label: "run", kind: "schedule" },
  ],
};

export default topic;
