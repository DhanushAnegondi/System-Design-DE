// C1b production board. Our design from content/claims/c1b.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "kafka-partition-sizing",
  workflow: [
    { icon: "api", title: "Save the ride" },
    { icon: "job", title: "Publish by ride id" },
    { icon: "job", title: "Keep newest state" },
    { icon: "alert", title: "Watch each partition" },
  ],
  scale: "A small team can start with a managed queue, or the database alone, until one consumer cannot keep up.",
  endsOnNodes: true,
  tiers: [
    { label: "Product", nodes: ["rider", "api", "db"] },
    { label: "Stream", nodes: ["publisher", "topic"] },
    { label: "Process", nodes: ["monitor", "consumer"] },
    { label: "Readers", nodes: ["serving", "status", "ops"] },
  ],
  nodes: [
    { id: "rider", icon: "device", name: "Rider app", role: "ride actions", job: "Sends each unlock, lock and payment.", at: [0, 0], cards: ["kafka--semantic-partitioning-by-key"] },
    { id: "api", icon: "api", name: "Ride API", role: "one transaction", job: "Saves the ride's new state and an outbox row with the ride's next number, together.", at: [1, 0], cards: ["aws--lambda-web-api"] },
    { id: "db", icon: "database", name: "Ride database", role: "state and outbox", job: "Holds each ride's state, its latest number and the events waiting to be sent.", at: [2, 0], cards: ["kafka--semantic-partitioning-by-key"] },
    { id: "publisher", icon: "job", name: "Outbox publisher", role: "one job", job: "Sends outbox rows in each ride's order, keyed by ride id, and marks them sent once Kafka acknowledges.", at: [2, 1], cards: ["kafka--producer-app-resends-not-deduplicated"] },
    { id: "topic", icon: "kafka", name: "Ride events topic", role: "keyed by ride id", job: "Events of one ride share a partition while the partition count stays the same.", at: [3, 1], cards: ["kafka--same-key-same-partition"] },
    { id: "consumer", icon: "job", name: "Ride-state consumer", role: "a consumer group", job: "Writes a ride's state only if its number is higher, then commits its position.", at: [5, 1], cards: ["kafka--consumer-commit-order-semantics"] },
    { id: "monitor", icon: "alert", name: "Partition alerting", role: "lag and offsets", job: "Reads lag and end offsets per partition and alerts on a hot or lagging one.", at: [5, 0], cards: ["kafka--consumer-groups-tool-shows-lag"] },
    { id: "serving", icon: "database", name: "Serving database", role: "newest state", job: "Holds the newest state of each ride and that change's number.", at: [5, 2], cards: ["kafka--consumer-commit-order-semantics"] },
    { id: "status", icon: "api", name: "Ride-status API", role: "reads state", job: "Reads a ride's state and the number of the last change applied.", at: [4, 2], cards: ["aws--lambda-web-api"] },
    { id: "ops", icon: "web", name: "Operations app", role: "web app", job: "Shows each ride's state and the number of the last change applied.", at: [2, 2], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "rider", to: "api", kind: "data" },
    { from: "api", to: "db", label: "save", kind: "data" },
    { from: "db", to: "publisher", kind: "data" },
    { from: "publisher", to: "topic", label: "send", kind: "data" },
    { from: "topic", to: "consumer", kind: "data" },
    { from: "consumer", to: "serving", label: "write", kind: "data" },
    { from: "serving", to: "status", kind: "data" },
    { from: "status", to: "ops", kind: "data" },
    { from: "topic", to: "monitor", kind: "control" },
  ],
};

export default topic;
