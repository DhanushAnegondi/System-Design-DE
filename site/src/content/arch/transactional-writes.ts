import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "transactional-writes",
  workflow: [
    { icon: "postgres", title: "Write the bill in one transaction" },
    { icon: "postgres", title: "Record the night once" },
    { icon: "kafka", title: "Publish receipts in one transaction" },
    { icon: "service", title: "Read committed records only" },
  ],
  scale:
    "A small setup is only the night job and its one transaction. The live receipts path is information; the bill is what is charged.",
  spread: true,
  nodes: [
    { id: "offsets", icon: "kafka", name: "Offsets topic", role: "Kafka internal", job: "Holds the fare service's read position for ride-ends, written in the same transaction as its output.", at: [0, 2], cards: ["kafka--transaction-offsets-with-output"] },
    { id: "rider", icon: "web", name: "Rider web app", role: "riders", job: "Ends a ride, and later shows the receipt message.", at: [3, 1], cards: ["aws--lambda-web-api"] },
    { id: "notify", icon: "service", name: "Notification service", role: "receipts", job: "Reads receipts with read_committed and skips a ride ID it has recorded as sent. A crash between sending and recording can send twice.", at: [2, 1], cards: ["kafka--consumer-isolation-level"] },
    { id: "finance", icon: "web", name: "Finance web app", role: "readers", job: "Shows the bill, and live totals labelled 'not the bill'.", at: [2, 2], cards: ["aws--lambda-web-api"] },
    { id: "billapi", icon: "api", name: "Billing API", role: "service", job: "Reads charges and total in one query. On a cache miss it fills the cache.", at: [4, 2], cards: ["aws--elasticache-lazy-loading"] },
    { id: "cache", icon: "cache", name: "Cache", role: "assumed 5 min", job: "Keeps a published night's bill for an assumed 5 minutes.", at: [5, 2], cards: ["aws--elasticache-lazy-loading"] },
    { id: "fare", icon: "service", name: "Fare service", role: "one transaction", job: "Reads ride-end events with enable.auto.commit=false (no separate consumer commits). In one Kafka transaction it writes the receipt, a total update event and its next read offsets, with the consumer's group metadata.", at: [0, 1], cards: ["kafka--producer-transactions-atomic", "kafka--send-offsets-no-auto-commit", "kafka--send-offsets-group-metadata-fencing"] },
    { id: "topics", icon: "kafka", name: "Fare topics", role: "receipts, totals", job: "The fare-receipts and zone-fare-totals topics. zone-fare-totals carries update events, not a stored sum.", at: [1, 1], cards: ["kafka--producer-transactions-atomic"] },
    { id: "ops", icon: "service", name: "Operations service", role: "live totals", job: "Reads total update events with read_committed and sums them. A ride event sent again is counted twice, so these totals are not the bill.", at: [1, 2], cards: ["kafka--consumer-isolation-level"] },
    { id: "billdb", icon: "postgres", name: "Billing database", role: "PostgreSQL", job: "Holds charges, night_total and bill_run.", at: [4, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "rideends", icon: "kafka", name: "Ride-ends topic", role: "ride-end events", job: "Gets one event after the ride is saved. It can be lost or sent again here; the night bill reads the database.", at: [0, 0], cards: ["kafka--producer-transactions-atomic"] },
    { id: "rideapi", icon: "api", name: "Ride API", role: "service", job: "Saves the ride, and after that commit sends the ride-end event.", at: [2, 0], cards: ["aws--lambda-web-api"] },
    { id: "appdb", icon: "postgres", name: "App database", role: "rides", job: "The rides table, in PostgreSQL.", at: [3, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "billjob", icon: "lambda", name: "Billing job", role: "a Lambda function", job: "Each night reads the rides and writes charges, total and run record in one transaction.", at: [4, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Hears about a failed or refused bill run.", at: [5, 0], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "rider", to: "rideapi", label: "end", kind: "data", sCurve: true },
    { from: "rideapi", to: "appdb", label: "save", kind: "data" },
    { from: "rideapi", to: "rideends", label: "send", kind: "data" },
    { from: "rideends", to: "fare", label: "read", kind: "data" },
    { from: "fare", to: "topics", label: "write", kind: "data" },
    { from: "fare", to: "offsets", label: "position", kind: "control" },
    { from: "topics", to: "notify", label: "read", kind: "data" },
    { from: "notify", to: "rider", label: "receipt", kind: "data" },
    { from: "topics", to: "ops", label: "read", kind: "data" },
    { from: "ops", to: "finance", label: "live", kind: "data" },
    { from: "appdb", to: "billjob", label: "read", kind: "data" },
    { from: "billjob", to: "billdb", label: "write", kind: "data" },
    { from: "billdb", to: "billapi", label: "read", kind: "data" },
    { from: "billapi", to: "cache", label: "fill", kind: "data" },
    { from: "billapi", to: "finance", label: "bill", kind: "data" },
    { from: "billjob", to: "alert", label: "failed", kind: "control" },
  ],
};

export default topic;
