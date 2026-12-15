import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "ordered-delivery",
  workflow: [
    { icon: "api", title: "Number each event at its source" },
    { icon: "kafka", title: "Key the topic by bike" },
    { icon: "postgres", title: "Apply only a higher number" },
    { icon: "alert", title: "Alert on held and stuck events" },
  ],
  scale:
    "A small setup: the ride API updates the bikes table directly in one database transaction. No queue is needed until a second system must follow the changes.",
  nodes: [
    { id: "apps", icon: "web", name: "Rider and repair apps", role: "mobile and web", job: "The rider app sends unlock and lock requests and the repair web app sends repair requests, each with a request ID.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Ride API", role: "service", job: "In one transaction locks the bike row, takes its next sequence number and writes rides, bikes and outbox. One bike and number appear once.", at: [1, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "db", icon: "postgres", name: "Ride database", role: "rides, bikes, outbox", job: "The outbox lists the events still to send, saved together with the ride.", at: [2, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "relay", icon: "job", name: "Outbox relay", role: "one at a time", job: "Sends each bike's events in sequence and marks one sent only after a confirmation with an offset. Topics are created before traffic.", at: [3, 0], cards: ["kafka--librdkafka-idempotence-keeps-order"] },
    { id: "topic", icon: "kafka", name: "Event topic", role: "key: bike ID", job: "Keeps each bike's events in one partition.", at: [4, 0], cards: ["kafka--same-key-same-partition"] },
    { id: "consumer", icon: "job", name: "Status consumer", role: "job", job: "Applies only a higher sequence number. A conflict is written once per topic, partition and offset. Commits its Kafka offset only after the database commit.", at: [4, 1], cards: ["postgres--on-conflict-update-where", "kafka--consumer-commit-order-semantics"] },
    { id: "status", icon: "postgres", name: "Status database", role: "status and held", job: "The bike_status table and the held_events table.", at: [3, 1], cards: ["postgres--on-conflict-update-where"] },
    { id: "map", icon: "api", name: "Map API", role: "service", job: "Answers from the cache; on a miss reads bike_status and fills the cache.", at: [3, 2], cards: ["aws--elasticache-lazy-loading"] },
    { id: "cache", icon: "cache", name: "Station cache", role: "short expiry", job: "Bikes per station, with an expiry of an assumed 10 seconds.", at: [4, 2], cards: ["aws--elasticache-lazy-loading"] },
    { id: "web", icon: "web", name: "Map web app", role: "riders", job: "Shows the available bikes.", at: [2, 2], cards: ["aws--lambda-web-api"] },
    { id: "monitor", icon: "job", name: "Monitoring job", role: "job", job: "Reads the oldest unsent outbox row and the number of held events.", at: [2, 1], cards: ["aws--lambda-web-api"] },
    { id: "alerting", icon: "alert", name: "Alerting", role: "notices", job: "Tells a person about stuck or held events.", at: [1, 1], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "apps", to: "api", label: "ask", kind: "data" },
    { from: "api", to: "db", label: "commit", kind: "data" },
    { from: "db", to: "relay", label: "read", kind: "data" },
    { from: "relay", to: "topic", label: "send", kind: "data" },
    { from: "topic", to: "consumer", label: "read", kind: "data" },
    { from: "consumer", to: "status", label: "apply", kind: "data" },
    { from: "status", to: "map", label: "read", kind: "data" },
    { from: "map", to: "cache", label: "fill", kind: "data" },
    { from: "map", to: "web", label: "show", kind: "data" },
    { from: "db", to: "monitor", label: "read", kind: "data" },
    { from: "status", to: "monitor", label: "read", kind: "data" },
    { from: "monitor", to: "alerting", label: "notice", kind: "data" },
  ],
};

export default topic;
