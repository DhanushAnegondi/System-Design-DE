// G3 production board. Our design from content/claims/g3.md; the Kafka flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "upstream-schema-change",
  workflow: [
    { icon: "kafka", title: "Hold at the bad offset" },
    { icon: "job", title: "Read both shapes, park the rest" },
    { icon: "postgres", title: "Write, then commit the offset" },
    { icon: "alert", title: "Prove every offset was seen" },
  ],
  scale: "The part that fails is marked red: the loader stops at one record it cannot read.",
  endsOnNodes: true,
  tiers: [
    { label: "Source", nodes: ["app"] },
    { label: "Transport", nodes: ["topic"] },
    { label: "Processing", nodes: ["loader"] },
    { label: "Database", nodes: ["replay", "tables"] },
    { label: "Watch", nodes: ["monitor"] },
  ],
  nodes: [
    { id: "app", icon: "api", name: "Ride app", role: "writes ride events", job: "Writes one JSON event per ride change to the topic, keyed by ride id. Events with the same key go to the same partition.", at: [0, 1], cards: ["kafka--same-key-same-partition"] },
    { id: "topic", icon: "kafka", name: "Rides topic", role: "kept for retention", job: "Holds the events in the order written within a partition. Retention is how long consumers have to read them.", at: [1, 1], cards: ["kafka--retention-is-a-read-deadline"] },
    { id: "loader", icon: "job", name: "Loader service", role: "stops at one record", job: "Reads the topic and, in one transaction, writes the ride, a seen row for the record and any parked record; only after the commit does it commit its offset.", at: [2, 1], cards: ["kafka--committed-offset-next-message"], failing: true },
    { id: "replay", icon: "job", name: "Replay job", role: "parked records", job: "Reads parked records and, in one transaction, writes the ride, the seen outcome and the parked status. A write for a higher version only.", at: [3, 0], cards: ["postgres--on-conflict-update-where"] },
    { id: "tables", icon: "postgres", name: "Rides, parked and seen tables", role: "one transaction", job: "Hold the latest state of each ride, one seen row per topic, partition and offset, and the parked records with their raw bytes.", at: [3, 1], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "monitor", icon: "alert", name: "Monitor job", role: "pages on-call", job: "Reads the group's lag and the parked count, and pages the on-call person.", at: [2, 2], cards: ["kafka--consumer-groups-tool-shows-lag"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "topic", kind: "data" },
    { from: "topic", to: "loader", kind: "data" },
    { from: "loader", to: "tables", kind: "data" },
    { from: "replay", to: "tables", kind: "data" },
    { from: "tables", to: "monitor", kind: "control" },
    { from: "topic", to: "monitor", kind: "control" },
  ],
};

export default topic;
