import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "kafka-partitions-offsets-groups",
  workflow: [
    { icon: "kafka", title: "By default the key picks a partition" },
    { icon: "kafka", title: "Each partition appends in order" },
    { icon: "service", title: "A group shares out the partitions" },
    { icon: "service", title: "A consumer fails; another takes over" },
    { icon: "kafka", title: "Resume at a still-valid committed offset" },
  ],
  nodes: [
    { id: "app", icon: "service", name: "Order service", role: "producer", job: "Sends each event with a key. With default partitioning and an unchanged partition count, one order stays in one partition.", at: [0, 0], cards: ["kafka--producer-default-partitioner", "kafka--adding-partitions-remaps-keys"] },
    { id: "kafka", icon: "msk", name: "Kafka (Amazon MSK)", role: "topic", job: "Stores each partition as an ordered log and keeps events after they are read.", at: [1, 0], cards: ["kafka--partition-read-order", "aws--msk-managed-kafka", "kafka--events-decoupled-durable-replay"] },
    { id: "flink", icon: "flink", name: "Flink job", role: "stream processor", job: "Reads the topic and processes each event.", at: [2, 0], cards: ["flink--kafka-connector-reads-writes", "kafka--consumer-offset-position", "kafka--consumer-auto-offset-reset"] },
    { id: "other", icon: "service", name: "Another service", role: "own consumer group", job: "A separate consumer group gets the same events and keeps its own position.", at: [1, 1], cards: ["kafka--consumer-groups-deliver-once-per-group", "kafka--consumer-position-next-record"] },
    { id: "web", icon: "web", name: "Shop web app", role: "shoppers", job: "In our design, shoppers place orders here and the web app calls the order service.", at: [0, 1], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "app", to: "kafka", label: "send", kind: "data" },
    { from: "kafka", to: "flink", label: "read", kind: "data" },
    { from: "kafka", to: "other", label: "read", kind: "data" },
    { from: "web", to: "app", label: "request", kind: "data" },
  ],
};

export default topic;
