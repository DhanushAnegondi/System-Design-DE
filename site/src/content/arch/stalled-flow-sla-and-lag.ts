import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "stalled-flow-sla-and-lag",
  workflow: [
    { icon: "kafka", title: "Is the consumer keeping up?" },
    { icon: "postgres", title: "Is anything arriving?" },
    { icon: "job", title: "Is the day's result there?" },
    { icon: "alert", title: "Tell a person" },
  ],
  scale:
    "A small setup needs no queue: the API writes the table, and one scheduled query checks freshness per station and the daily deadline.",
  nodes: [
    { id: "docks", icon: "device", name: "Docks, rider app", role: "devices, web", job: "Report each unlock and lock.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "rideapi", icon: "api", name: "Ride API", role: "service", job: "Writes the ride and an outbox row in one transaction.", at: [0, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "appdb", icon: "postgres", name: "App database", role: "with outbox", job: "Holds rides and the events still to be published.", at: [1, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "relay", icon: "job", name: "Outbox relay", role: "job", job: "Reads the outbox and publishes each event with its outbox id, keyed by station. A crash after publishing can send an event twice.", at: [2, 0], cards: ["kafka--same-key-same-partition"] },
    { id: "topic", icon: "kafka", name: "Kafka topic", role: "dock events", job: "Holds the events. The broker also knows how far the group has committed.", at: [3, 0], cards: ["kafka--consumer-groups-tool-shows-lag"] },
    { id: "consumer", icon: "job", name: "Status consumer", role: "job", job: "Applies each event id once, with the station status, in one database transaction, then commits the offset.", at: [4, 0], cards: ["kafka--committed-position-stored"] },
    { id: "db", icon: "postgres", name: "Station database", role: "events, days", job: "Holds dock_events, station status, the station list and the publications table.", at: [4, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "daily", icon: "job", name: "Daily job", role: "scheduled", job: "Builds the day's table, then writes a publications row.", at: [4, 2], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "mapapi", icon: "api", name: "Map API", role: "service", job: "On a cache miss reads station status and fills the cache.", at: [5, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "cache", icon: "cache", name: "Status cache", role: "assumed 10 s", job: "Keeps bikes per station for a short, assumed 10 seconds.", at: [5, 2], cards: ["aws--elasticache-lazy-loading"] },
    { id: "mapweb", icon: "web", name: "Map web app", role: "riders", job: "Shows counts and the time of the newest event behind them.", at: [5, 0], cards: ["aws--lambda-web-api"] },
    { id: "monitor", icon: "job", name: "Monitor job", role: "own schedule", job: "Reads offsets, the oldest unread record, the oldest unpublished outbox row, the table, the station list and publications. For example a scheduled Lambda function.", at: [3, 1], cards: ["kafka--consumer-groups-tool-shows-lag"] },
    { id: "results", icon: "postgres", name: "Check results", role: "every run", job: "One value per check, every run, so a missing run shows.", at: [3, 2], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "alarms", icon: "alert", name: "Alarm service", role: "metrics", job: "Raises a notice when a value breaks its limit, and when no value arrives.", at: [2, 1], cards: ["aws--cloudwatch-missing-data-default"] },
    { id: "oncall", icon: "person", name: "On-call engineer", role: "a person", job: "Gets the notice and reads the checks.", at: [1, 1], cards: ["aws--cloudwatch-missing-data-default"] },
  ],
  edges: [
    { from: "docks", to: "rideapi", label: "events", kind: "data" },
    { from: "rideapi", to: "appdb", label: "write", kind: "data" },
    { from: "appdb", to: "relay", label: "read", kind: "data" },
    { from: "relay", to: "topic", label: "send", kind: "data" },
    { from: "topic", to: "consumer", label: "read", kind: "data" },
    { from: "consumer", to: "db", label: "write", kind: "data" },
    { from: "daily", to: "db", label: "publish", kind: "data" },
    { from: "db", to: "mapapi", label: "read", kind: "data" },
    { from: "mapapi", to: "cache", label: "fill", kind: "data" },
    { from: "mapapi", to: "mapweb", label: "show", kind: "data" },
    { from: "topic", to: "monitor", label: "read", kind: "control" },
    { from: "db", to: "monitor", label: "read", kind: "control" },
    { from: "monitor", to: "results", label: "record", kind: "data" },
    { from: "monitor", to: "alarms", label: "values", kind: "data" },
    { from: "alarms", to: "oncall", label: "notice", kind: "data" },
  ],
};

export default topic;
