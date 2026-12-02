// Q1 production board. Our design from content/claims/q1.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "back-of-envelope-sizing",
  workflow: [
    { icon: "api", title: "Collect events" },
    { icon: "queue", title: "Carry the peak" },
    { icon: "database", title: "Serve live state" },
    { icon: "iceberg", title: "Keep the history" },
  ],
  scale: "A small team at 20 events a second can write straight to the database and skip the stream. Add the stream when the peak outgrows what that database has been load-tested to take.",
  endsOnNodes: true,
  tiers: [
    { label: "Product", nodes: ["app", "api"] },
    { label: "Stream", nodes: ["topic", "alert"] },
    { label: "Live", nodes: ["live", "serving", "riderapi"] },
    { label: "Lake", nodes: ["loader", "lake", "report"] },
    { label: "Riders", nodes: ["screen"] },
  ],
  nodes: [
    { id: "app", icon: "device", name: "Rider app", role: "taps and pings", job: "Sends each event with its own event id and keeps it until the API accepts it.", at: [0, 0], cards: ["aws--kinesis-putrecords-partial-failure"] },
    { id: "api", icon: "api", name: "Collect API", role: "takes events", job: "Writes events to the stream. It answers the app only once the stream has accepted the event, and sends rejected records again.", at: [0, 1], cards: ["aws--kinesis-putrecords-partial-failure"] },
    { id: "topic", icon: "queue", name: "Event topic", role: "the stream", job: "Carries every event, in slices sized for the peak, to two readers.", at: [1, 1], cards: ["aws--kinesis-shard-limits"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Watches rejected writes, reader lag, disk use, and a normal day that brings no events.", at: [1, 0], cards: ["aws--kinesis-write-throttle-metric"] },
    { id: "live", icon: "job", name: "Live consumer", role: "newest wins", job: "Stores a bike's first event, then replaces the state only with a later event in that bike's order, in one statement, so a repeat changes nothing.", at: [2, 0], cards: ["kafka--consumer-group-one-consumer-per-partition"] },
    { id: "serving", icon: "database", name: "Serving database", role: "state per bike", job: "Holds the current state of each bike.", at: [3, 0], cards: ["aws--lambda-web-api"] },
    { id: "riderapi", icon: "api", name: "Rider API", role: "nearby bikes", job: "Reads current state and answers with the bikes nearby.", at: [4, 0], cards: ["aws--lambda-web-api"] },
    { id: "screen", icon: "web", name: "Rider map app", role: "the rider", job: "The rider app again, showing bikes nearby.", at: [5, 0], cards: ["aws--lambda-web-api"] },
    { id: "loader", icon: "job", name: "Lake loader job", role: "files to the lake", job: "Writes files, then one commit that adds them and records how far in the stream it read. An event can still land twice.", at: [2, 1], cards: ["iceberg--target-file-size-512mb"] },
    { id: "lake", icon: "iceberg", name: "Lake table", role: "Iceberg", job: "Holds the history of events as files.", at: [3, 1], cards: ["iceberg--target-file-size-512mb"] },
    { id: "report", icon: "job", name: "Nightly report job", role: "one day", job: "Reads one day of events and counts each event id once.", at: [4, 1], cards: ["spark--files-max-partition-bytes"] },
  ],
  edges: [
    { from: "app", to: "api", label: "send", kind: "data" },
    { from: "api", to: "topic", kind: "data" },
    { from: "topic", to: "alert", kind: "control" },
    { from: "topic", to: "live", kind: "data" },
    { from: "live", to: "serving", label: "write", kind: "data" },
    { from: "serving", to: "riderapi", kind: "data" },
    { from: "riderapi", to: "screen", kind: "data" },
    { from: "topic", to: "loader", kind: "data" },
    { from: "loader", to: "lake", label: "commit", kind: "data" },
    { from: "lake", to: "report", kind: "data" },
  ],
};

export default topic;
