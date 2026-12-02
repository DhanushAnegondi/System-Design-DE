// G11 production board. Our design from content/claims/g11.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "payment-fraud-signals",
  workflow: [
    { icon: "api", title: "The API reads stored features and scores the payment" },
    { icon: "postgres", title: "The payment, its decision and an outbox row commit together" },
    { icon: "service", title: "The relay publishes each outbox row to Kafka" },
    { icon: "flink", title: "The job keeps one state per card and per shop" },
    { icon: "dynamodb", title: "The feature store holds the answer the API reads" },
  ],
  scale: "A small team with few payments can score in the API from a table that a query refreshes every minute and leave out the stream job: each extra part is a thing that can lag.",
  endsOnNodes: true,
  tiers: [
    { label: "App", nodes: ["shop", "api", "pg"] },
    { label: "Stores", nodes: ["dynamo", "s3"] },
    { label: "Stream", nodes: ["flink", "kafka", "relay"] },
    { label: "Control", nodes: ["review", "cases", "monitor"] },
  ],
  nodes: [
    { id: "shop", icon: "web", name: "Shop checkout app", role: "sends each payment", job: "Sends the payment to our API and gives up if no answer comes within its own limit. It writes nothing of ours.", at: [0, 0], cards: ["aws--outbox-same-transaction"] },
    { id: "api", icon: "api", name: "Payment API", role: "scores and records", job: "Reads the card item and the shop item with one attempt and a 100 ms deadline, applies our rules and answers. It is the only writer of payments and outbox: payment, decision and outbox row commit together.", at: [1, 0], cards: ["aws--dynamodb-sdk-automatic-retry", "aws--dynamodb-backoff-example-waits", "aws--outbox-same-transaction", "aws--dynamodb-eventual-default"] },
    { id: "pg", icon: "postgres", name: "PostgreSQL", role: "payments and outbox", job: "Holds payments, one row for each payment with its decision, its basis and the features used, and the outbox.", at: [2, 0], cards: ["aws--outbox-same-transaction", "aws--outbox-duplicates-idempotent"] },
    { id: "relay", icon: "service", name: "Outbox relay", role: "publishes the outbox", job: "Reads the outbox rows and publishes them to the topic payments. It is the only writer of the topic, and after a crash it may publish a row again.", at: [3, 0], cards: ["kafka--linger-waits-or-batch-full", "kafka--producer-app-resends-not-deduplicated", "aws--outbox-duplicates-idempotent"] },
    { id: "kafka", icon: "kafka", name: "Kafka topic payments", role: "keyed by card token", job: "Keeps each payment event, with the same card in the same partition. It keeps records for 168 hours by default, longer than the 25 hours a rebuild reads.", at: [4, 0], cards: ["kafka--same-key-same-partition", "kafka--partition-count-consumer-parallelism", "kafka--retention-hours-default", "kafka--cannot-reduce-partitions"] },
    { id: "flink", icon: "flink", name: "Flink feature job", role: "keyed state", job: "Keeps one state per card token and per shop id, with buckets of counts and amounts, and writes the full item to the feature store. It is the only writer of the store and of the checkpoint files.", at: [4, 1], cards: ["flink--process-function-state-and-timers", "flink--key-groups-max-parallelism", "flink--default-state-backend-hashmap", "flink--recovery-restores-and-replays", "flink--dynamodb-sink-batchwriteitem"] },
    { id: "dynamo", icon: "dynamodb", name: "DynamoDB feature store", role: "one item per key", job: "Holds one item for each card and each shop, replaced whole by each put, plus the probe items. Eventually consistent reads may not show a very recent write.", at: [1, 2], cards: ["aws--dynamodb-putitem-replaces", "aws--dynamodb-eventual-may-miss-recent-write", "aws--dynamodb-item-max-400kb", "aws--dynamodb-partition-maximum"] },
    { id: "s3", icon: "s3", name: "Amazon S3", role: "checkpoint and savepoint files", job: "Holds the job's checkpoint and savepoint files. A checkpoint is Flink's and is deleted on cancel by default, while a savepoint is one we trigger.", at: [2, 2], cards: ["flink--checkpoints-not-retained-by-default", "flink--savepoint-user-triggered", "flink--checkpoint-full-size"] },
    { id: "review", icon: "service", name: "Review service", role: "second look and cases", job: "Finds fallback approvals in payments by their basis, scores each again from the stored features once the probes are fresh, and is the only writer of second_looks and review_cases. A score of 50 or more opens a case.", at: [1, 3], cards: ["aws--dynamodb-eventual-default", "aws--dynamodb-eventual-may-miss-recent-write"] },
    { id: "cases", icon: "postgres", name: "Review tables", role: "second looks and cases", job: "The second_looks and review_cases tables, in the same PostgreSQL database as payments. The review service is their only writer, and a score of 50 or more writes a case and its second look in one transaction.", at: [2, 3], cards: ["aws--outbox-same-transaction"] },
    { id: "monitor", icon: "alert", name: "Monitor service", role: "alerts and paging", job: "Reads the job's metrics, the lag of its consumer group, the checkpoint duration and size, the watermark's lag, the fallback share from payments and the oldest probe age, and pages the on-call engineer. It writes nothing.", at: [4, 3], cards: ["kafka--records-lag-max-current-offset", "flink--metric-last-checkpoint-duration", "flink--metric-current-input-watermark", "flink--source-watermark-lag"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "shop", to: "api", kind: "data", label: "pays" },
    { from: "api", to: "pg", kind: "data", label: "writes" },
    { from: "pg", to: "relay", kind: "data", label: "outbox" },
    { from: "relay", to: "kafka", kind: "data", label: "publishes" },
    { from: "kafka", to: "flink", kind: "data", label: "events" },
    { from: "dynamo", to: "api", kind: "data", label: "reads" },
    { from: "flink", to: "dynamo", kind: "data" },
    { from: "flink", to: "s3", kind: "data", label: "checkpoints" },
    { from: "dynamo", to: "review", kind: "data", label: "features" },
    { from: "flink", to: "monitor", kind: "data", label: "metrics" },
    { from: "review", to: "cases", kind: "data", label: "writes" },
  ],
};

export default topic;
