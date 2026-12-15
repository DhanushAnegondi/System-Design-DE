import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "errors-and-replay",
  workflow: [
    { icon: "kafka", title: "A record fails in the sink pipeline" },
    { icon: "kafka", title: "Retry a failure that can pass" },
    { icon: "kafka", title: "Set a bad record aside" },
    { icon: "service", title: "Fix the cause" },
    { icon: "job", title: "Replay with your own job; dedupe its writes" },
  ],
  nodes: [
    { id: "topic", icon: "kafka", name: "Kafka topics", role: "input and replay", job: "The records the sink reads, in write order within a partition: the input, and a replay topic only this connector reads.", at: [1, 0], cards: ["kafka--partition-read-order", "kafka--connect-sink-topics-list"] },
    { id: "connect", icon: "kafka", name: "Kafka Connect sink", role: "sink writer", job: "Retry follows the error type raised, not the value: only RetriableException is retried. errors.tolerance covers record processing errors; other write errors stop the task.", at: [2, 0], cards: ["kafka--connect-errors-retry-timeout", "kafka--connect-errors-tolerance", "kafka--connect-sink-put-retriable", "kafka--connect-retry-retriable-only"] },
    { id: "target", icon: "database", name: "Destination table", role: "the output", job: "Receives the good records, and later the replayed ones through the same sink.", at: [3, 0], cards: ["kafka--connect-sink-put-retriable"] },
    { id: "dlq", icon: "kafka", name: "Dead letter topic", role: "set aside", job: "Needs a configured topic. Gets eligible reported records; a write error arrives only if the connector reports it. A failed write here is only logged and counted.", at: [2, 1], cards: ["kafka--connect-dead-letter-queue-topic", "kafka--connect-dlq-context-headers", "kafka--connect-errant-record-reporter", "kafka--connect-dlq-produce-failure-logged"] },
    { id: "replay", icon: "airflow", name: "Airflow replay job", role: "your own job", job: "A job you write: after the fix it sends the set-aside records to the replay topic, so they pass the same steps. Reruns are safe only if the table's writes dedupe or check order.", at: [1, 1], cards: ["airflow--platform-schedules-workflows", "airflow--clear-task-to-rerun"] },
    { id: "web", icon: "web", name: "Shop web app", role: "shoppers", job: "Shoppers place orders here. It calls the orders API.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Orders API", role: "producer", job: "In our design, writes one record per order to the Kafka topic.", at: [0, 0], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "topic", to: "connect", label: "read", kind: "data" },
    { from: "connect", to: "target", label: "write", kind: "data" },
    { from: "connect", to: "dlq", label: "reported", kind: "control" },
    { from: "dlq", to: "replay", label: "read", kind: "control" },
    { from: "replay", to: "topic", label: "replay", kind: "data" },
    { from: "web", to: "api", label: "request", kind: "data" },
    { from: "api", to: "topic", label: "send", kind: "data" },
  ],
};

export default topic;
