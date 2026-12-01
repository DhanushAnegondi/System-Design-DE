// G16 production board. Our design from content/claims/g16.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "iot-telemetry",
  workflow: [
    { icon: "device", title: "Send a reading" },
    { icon: "msk", title: "Keep every copy" },
    { icon: "alert", title: "Warn in minutes" },
    { icon: "snowflake", title: "Build trusted hours" },
  ],
  scale: "A few hundred sensors need less: they write straight to one database, and a scheduled query does alerts and silence.",
  endsOnNodes: true,
  tiers: [
    { label: "Devices", nodes: ["sensors"] },
    { label: "Intake", nodes: ["iot"] },
    { label: "Log", nodes: ["kafka"] },
    { label: "Alerts", nodes: ["live", "notifier", "flink"] },
    { label: "History", nodes: ["tables", "jobs", "sink"] },
    { label: "Serving", nodes: ["api", "web"] },
  ],
  nodes: [
    { id: "sensors", icon: "device", name: "Fridge probes", role: "100,000 sensors", job: "Each sends a reading with its identity and event time, and keeps it until acknowledged.", at: [0, 0], cards: ["aws--iot-qos1-resent-until-puback"] },
    { id: "iot", icon: "iot-core", name: "AWS IoT Core", role: "MQTT and rules", job: "Takes each reading over MQTT. Its rule adds the received time and sends it on; a failed write goes to an Amazon S3 bucket, to be replayed.", at: [0, 1], cards: ["aws--iot-kafka-action", "aws--iot-rule-error-action"] },
    { id: "kafka", icon: "msk", name: "Kafka (Amazon MSK)", role: "keyed by sensor", job: "Holds every delivered reading, resends and replays included, keyed by sensor id.", at: [1, 0], cards: ["kafka--same-key-same-partition"] },
    { id: "flink", icon: "flink", name: "Flink", role: "5 minute averages", job: "Reads the topic by event time, writes the latest value, and an alert item for a window over the limit.", at: [2, 0], cards: ["flink--watermark-lags-max-timestamp"] },
    { id: "live", icon: "dynamodb", name: "DynamoDB live store", role: "latest and alerts", job: "Holds the latest value per sensor and the alert items.", at: [3, 0], cards: ["aws--dynamodb-conditional-put-no-overwrite"] },
    { id: "notifier", icon: "job", name: "Notifier job", role: "messages staff", job: "Our own job: reads unsent alert items, sends each to the store staff's phones, then marks it sent. A failed send is tried again.", at: [4, 0], cards: ["aws--dynamodb-conditional-put-no-overwrite"] },
    { id: "sink", icon: "snowflake", name: "Snowflake sink", role: "Kafka connector", job: "The Snowflake Connector for Kafka loads every record, with its partition and offset.", at: [4, 2], cards: ["snowflake--kafka-connector-v4-exactly-once"] },
    { id: "tables", icon: "snowflake", name: "Snowflake", role: "raw and reports", job: "Holds raw readings, the sensor registry, hourly rows and the silent list.", at: [4, 1], cards: ["snowflake--stream-append-only-type"] },
    { id: "jobs", icon: "job", name: "History jobs", role: "Snowflake tasks", job: "Every 5 minutes: rebuild touched hours from raw, and list silent sensors.", at: [3, 1], cards: ["snowflake--task-one-instance-skips"] },
    { id: "api", icon: "api", name: "Operations API", role: "reads and registry", job: "Reads history, coverage, silent list, latest and alerts, and records installed and retired sensors.", at: [5, 1], cards: ["snowflake--stream-append-only-type"] },
    { id: "web", icon: "web", name: "Store web app", role: "what staff see", job: "Shows staff the alerts, latest values, history and silent sensors.", at: [5, 0], cards: ["aws--iot-last-will"] },
  ],
  // The order matters to the router.
  edges: [
    { from: "live", to: "api", kind: "data" },
    { from: "tables", to: "api", kind: "data" },
    { from: "api", to: "web", kind: "data" },
    { from: "iot", to: "kafka", label: "rule", kind: "data" },
    { from: "sensors", to: "iot", label: "send", kind: "data" },
    { from: "jobs", to: "tables", kind: "data" },
    { from: "live", to: "notifier", kind: "data" },
    { from: "api", to: "tables", kind: "data" },
    { from: "kafka", to: "flink", kind: "data" },
    { from: "tables", to: "jobs", kind: "data" },
    { from: "sink", to: "tables", kind: "data" },
    { from: "flink", to: "live", kind: "data" },
    { from: "notifier", to: "live", label: "sent", kind: "control" },
    { from: "kafka", to: "sink", kind: "data" },
  ],
};

export default topic;
