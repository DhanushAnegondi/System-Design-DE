import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "windowed-deduplication",
  workflow: [
    { icon: "device", title: "A sensor resends after a lost reply" },
    { icon: "kafka", title: "Both copies land in the topic" },
    { icon: "postgres", title: "Judge the ID within the window" },
    { icon: "alert", title: "Alert on conflicts and jumps" },
  ],
  scale:
    "The purge job is proposed. A small setup needs no Kafka: the sensor posts to a Lambda function that applies the same rule and writes PostgreSQL in one transaction. The rule is shown for one record at a time. Two copies handled at the same moment by two function instances are not covered here.",
  nodes: [
    { id: "sensors", icon: "device", name: "Fridge sensors", role: "devices", job: "Send readings with an event ID, and send one again when no reply comes back.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "ingest", icon: "api", name: "Ingest API", role: "API Gateway, Lambda", job: "Stamps the received time and writes each record to the topic, keyed by sensor ID.", at: [1, 0], cards: ["aws--lambda-web-api"] },
    { id: "topic", icon: "kafka", name: "Kafka topic", role: "readings", job: "Holds every record that was sent, copies included.", at: [2, 0], cards: ["kafka--same-key-same-partition"] },
    { id: "consumer", icon: "job", name: "Dedup consumer", role: "job", job: "Reads the topic and writes the ID, the reading, the outcome and its next offset in one transaction.", at: [3, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "state", icon: "postgres", name: "PostgreSQL", role: "IDs and readings", job: "The remembered IDs, accepted readings, outcomes and the consumer's position.", at: [3, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "purge", icon: "job", name: "Purge job", role: "proposed", job: "Deletes old IDs by a cutoff that still moves when one partition goes quiet: per partition, or with a rule for idle ones. Alerts if progress stops.", at: [4, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "api", icon: "api", name: "Reporting API", role: "service", job: "Answers from the cache; on a miss reads the accepted readings and fills the cache.", at: [2, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "cache", icon: "cache", name: "Latest cache", role: "short expiry", job: "The latest temperature of each fridge.", at: [1, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "web", icon: "web", name: "Manager web app", role: "store manager", job: "Shows each fridge's temperature.", at: [2, 2], cards: ["aws--lambda-web-api"] },
    { id: "monitor", icon: "job", name: "Monitoring job", role: "job", job: "Reads outcomes and looks for conflicts and a jump in repeats.", at: [3, 2], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "alerting", icon: "alert", name: "Alerting", role: "notices", job: "Tells a person about the conflicts and jumps.", at: [4, 2], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "sensors", to: "ingest", label: "send", kind: "data" },
    { from: "ingest", to: "topic", label: "write", kind: "data" },
    { from: "topic", to: "consumer", label: "read", kind: "data" },
    { from: "consumer", to: "state", label: "commit", kind: "data" },
    { from: "purge", to: "state", label: "delete", kind: "control" },
    { from: "state", to: "api", label: "read", kind: "data" },
    { from: "api", to: "cache", label: "fill", kind: "data" },
    { from: "api", to: "web", label: "show", kind: "data" },
    { from: "state", to: "monitor", label: "read", kind: "data" },
    { from: "monitor", to: "alerting", label: "notice", kind: "data" },
  ],
};

export default topic;
