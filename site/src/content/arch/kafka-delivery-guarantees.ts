// C2 production board. Our design from content/claims/c2.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "kafka-delivery-guarantees",
  workflow: [
    { icon: "database", title: "Save ride and fare" },
    { icon: "kafka", title: "Send until acknowledged" },
    { icon: "job", title: "Charge once per fare id" },
    { icon: "alert", title: "Compare and alert" },
  ],
  scale: "A small team can charge in the same database transaction as the ride, and add Kafka only when other readers need the fares.",
  endsOnNodes: true,
  tiers: [
    { label: "Watch", nodes: ["monitor", "alert"] },
    { label: "Fares", nodes: ["service", "db", "dispatcher"] },
    { label: "Stream", nodes: ["topic", "writer"] },
    { label: "Ledger", nodes: ["ledger", "billing", "rider"] },
  ],
  nodes: [
    { id: "service", icon: "api", name: "Fare service", role: "one transaction", job: "Saves the finished ride and an outbox row with a new fare id, together.", at: [0, 1], cards: ["kafka--publish-network-error-unknown"] },
    { id: "db", icon: "database", name: "Fare database", role: "rides and outbox", job: "Holds rides and the fares waiting to be sent. Sent rows stay 30 days, so a gap can be resent.", at: [1, 1], cards: ["kafka--producer-app-resends-not-deduplicated"] },
    { id: "dispatcher", icon: "job", name: "Dispatcher job", role: "producer", job: "Sends unsent rows and marks one sent only after an acknowledgement. It can send a fare twice.", at: [2, 1], cards: ["kafka--producer-app-resends-not-deduplicated"] },
    { id: "topic", icon: "kafka", name: "Ride fares topic", role: "3 copies", job: "Stores each fare in 3 copies. A write needs at least 2 in sync.", at: [2, 0], cards: ["kafka--min-insync-replicas-acks-all"] },
    { id: "writer", icon: "job", name: "Ledger writer", role: "consumer", job: "Writes the charge and a delivery row in one transaction, then commits its position. Alerts on a mismatch or an offset reset.", at: [3, 0], cards: ["kafka--consumer-commit-order-semantics"] },
    { id: "ledger", icon: "postgres", name: "Ledger database", role: "PostgreSQL", job: "Holds one charge per fare id, every delivery row, and rejected records.", at: [4, 0], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "monitor", icon: "job", name: "Gap check job", role: "compares", job: "Reads the outbox and the ledger, and lists sent fares that have no charge. A person resends them.", at: [4, 1], cards: ["kafka--retention-is-a-read-deadline"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Hears from the writer about mismatches and resets, and from the monitor about missing fares.", at: [3, 1], cards: ["kafka--auto-offset-reset-default-latest"] },
    { id: "billing", icon: "api", name: "Billing service", role: "reads charges", job: "Reads a rider's charges from the ledger.", at: [5, 0], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "rider", icon: "web", name: "Rider web app", role: "ride history", job: "Shows each ride with its charge.", at: [6, 0], cards: ["postgres--pg16-on-conflict-do-nothing"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "service", to: "db", kind: "data" },
    { from: "db", to: "dispatcher", kind: "data" },
    { from: "dispatcher", to: "topic", label: "send", kind: "data" },
    { from: "topic", to: "writer", kind: "data" },
    { from: "writer", to: "ledger", kind: "data" },
    { from: "ledger", to: "billing", kind: "data" },
    { from: "billing", to: "rider", kind: "data" },
    { from: "db", to: "monitor", kind: "control" },
    { from: "ledger", to: "monitor", kind: "control" },
    { from: "monitor", to: "alert", kind: "control" },
    { from: "writer", to: "alert", kind: "control" },
  ],
};

export default topic;
