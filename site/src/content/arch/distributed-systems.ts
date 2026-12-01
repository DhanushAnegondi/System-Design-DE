// H1 production board. Our design from content/claims/h1.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "distributed-systems",
  workflow: [
    { icon: "api", title: "Take the change" },
    { icon: "postgres", title: "Copy the orders" },
    { icon: "dynamodb", title: "Check the version" },
    { icon: "kafka", title: "Keep the taps" },
  ],
  scale: "A small app needs less: one PostgreSQL server with backups, baskets in the same database and no Kafka. A failover tool is not drawn.",
  endsOnNodes: true,
  tiers: [
    { label: "App", nodes: ["app"] },
    { label: "APIs", nodes: ["api", "collect"] },
    { label: "Live data", nodes: ["orders", "basket", "taps"] },
    { label: "Standby copy", nodes: ["replication", "standby"] },
    { label: "Readers", nodes: ["reports", "consumer"] },
  ],
  nodes: [
    { id: "app", icon: "device", name: "Food delivery app", role: "customer's phone", job: "Places orders, changes the basket and sends screen taps. A basket change keeps one id across retries.", at: [0, 1], cards: ["aws--dynamodb-optimistic-locking"] },
    { id: "api", icon: "api", name: "Order API", role: "orders and baskets", job: "Writes orders to the primary and reads the customer's own order back there. Changes baskets with conditional writes and strong reads.", at: [1, 0], cards: ["aws--lambda-web-api"] },
    { id: "collect", icon: "api", name: "Event collection API", role: "takes taps", job: "Sends each tap to the topic with the customer id as key and acks all.", at: [1, 2], cards: ["kafka--same-key-same-partition"] },
    { id: "orders", icon: "postgres", name: "Orders database", role: "PostgreSQL primary", job: "The one server that takes order writes.", at: [2, 0], cards: ["postgres--pg16-async-failover-data-loss"] },
    { id: "basket", icon: "dynamodb", name: "Basket table", role: "Amazon DynamoDB", job: "One item for each basket: the dishes, a version and the last 20 change ids.", at: [2, 1], cards: ["aws--dynamodb-optimistic-locking"] },
    { id: "taps", icon: "kafka", name: "Tap topic", role: "Apache Kafka", job: "Holds taps in partitions keyed by customer id, each partition with 3 copies.", at: [2, 2], cards: ["kafka--replication-factor-three-common"] },
    { id: "replication", icon: "postgres", name: "Streaming replication", role: "write-ahead log", job: "Sends the primary's write-ahead log, its record of changes, to the standby.", at: [3, 0], cards: ["postgres--pg16-standby-small-delay"] },
    { id: "standby", icon: "postgres", name: "Standby database", role: "PostgreSQL copy", job: "Serves reports, and can be promoted if the primary is lost. Its answers can be a little behind.", at: [4, 0], cards: ["postgres--pg16-hot-standby-eventually-consistent"] },
    { id: "reports", icon: "api", name: "Report API", role: "reads reports", job: "Reads from the standby, so a report can miss the newest orders.", at: [4, 1], cards: ["postgres--pg16-hot-standby-eventually-consistent"] },
    { id: "consumer", icon: "job", name: "Tap consumer", role: "reads taps", job: "Reads the taps. It must cope with a tap sent twice.", at: [4, 2], cards: ["kafka--consumer-group-one-consumer-per-partition"] },
  ],
  // The order matters to the router.
  edges: [
    { from: "app", to: "api", kind: "data" },
    { from: "app", to: "collect", kind: "data" },
    { from: "api", to: "orders", kind: "data" },
    { from: "api", to: "basket", kind: "data" },
    { from: "collect", to: "taps", kind: "data" },
    { from: "orders", to: "replication", kind: "data" },
    { from: "replication", to: "standby", kind: "data" },
    { from: "standby", to: "reports", kind: "data" },
    { from: "taps", to: "consumer", kind: "data" },
  ],
};

export default topic;
