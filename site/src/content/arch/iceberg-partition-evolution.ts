import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "iceberg-partition-evolution",
  workflow: [
    { icon: "kafka", title: "By default the key picks a Kafka partition" },
    { icon: "iceberg", title: "A column value chooses a table partition" },
    { icon: "kafka", title: "A hot key piles up in one place" },
    { icon: "iceberg", title: "Change the spec; old files keep theirs" },
    { icon: "iceberg", title: "Queries plan against both layouts" },
  ],
  nodes: [
    { id: "kafka", icon: "msk", name: "Kafka (Amazon MSK)", role: "keyed events", job: "With default key partitioning, the same serialized key reaches the same partition while the partition count is unchanged.", at: [0, 0], cards: ["kafka--same-key-same-partition", "kafka--adding-partitions-remaps-keys", "aws--msk-managed-kafka", "kafka--producer-default-partitioner"] },
    { id: "flink", icon: "flink", name: "Flink", role: "streaming writer", job: "Reads the topics and writes the table, whose transforms decide each row's partition.", at: [1, 0], cards: ["flink--kafka-connector-reads-writes", "iceberg--hidden-partitioning-transforms", "iceberg--flink-commit-after-checkpoint"] },
    { id: "table", icon: "iceberg", name: "Iceberg table on S3", role: "data files", job: "A new partition spec does not rewrite old data; each spec's files keep their layout.", at: [2, 0], cards: ["iceberg--partition-evolution", "iceberg--s3fileio-writes-s3", "iceberg--partition-evolution-split-planning"] },
    { id: "glue", icon: "glue", name: "AWS Glue Data Catalog", role: "Iceberg catalog", job: "Points to the current metadata, which holds the partition specs.", at: [2, 1], cards: ["iceberg--aws-glue-catalog", "iceberg--metadata-field-partition-specs", "iceberg--commit-swaps-metadata-pointer"] },
    { id: "snowflake", icon: "snowflake", name: "Snowflake", role: "query engine", job: "Queries the table through a catalog integration with Glue.", at: [3, 0], cards: ["snowflake--glue-catalog-integration", "snowflake--glue-iceberg-file-access"] },
    { id: "spark", icon: "spark", name: "Spark", role: "spec change", job: "ALTER TABLE adds a partition field. It changes metadata only, so existing files stay as they are.", at: [2, 2], cards: ["iceberg--spark-add-partition-field"] },
    { id: "web", icon: "web", name: "Shop web app", role: "shoppers", job: "Shoppers place and change orders here. It calls the orders API.", at: [0, 2], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Orders API", role: "producer", job: "In our design, sends an event with a key to Kafka for each order change.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "report", icon: "api", name: "Reporting API", role: "service", job: "In our design, queries Snowflake and sends the result to the dashboard.", at: [4, 0], cards: ["aws--lambda-web-api"] },
    { id: "dash", icon: "web", name: "Dashboard web app", role: "reports", job: "Shows the totals the reporting API sends back.", at: [4, 1], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "kafka", to: "flink", label: "read", kind: "data" },
    { from: "flink", to: "table", label: "files", kind: "data" },
    { from: "flink", to: "glue", label: "commit", kind: "control" },
    { from: "table", to: "snowflake", label: "scan", kind: "data" },
    { from: "glue", to: "snowflake", label: "pointer", kind: "control" },
    { from: "spark", to: "glue", label: "spec", kind: "control" },
    { from: "web", to: "api", label: "request", kind: "data" },
    { from: "api", to: "kafka", label: "send", kind: "data" },
    { from: "snowflake", to: "report", label: "rows", kind: "data" },
    { from: "report", to: "dash", label: "reply", kind: "data" },
  ],
};

export default topic;
