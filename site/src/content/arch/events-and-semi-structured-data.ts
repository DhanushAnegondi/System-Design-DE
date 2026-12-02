import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "events-and-semi-structured-data",
  workflow: [
    { icon: "kafka", title: "Receive the message" },
    { icon: "postgres", title: "Keep its text" },
    { icon: "job", title: "Parse it into tables" },
    { icon: "alert", title: "Alert on what was kept back" },
  ],
  scale:
    "A small setup: the API writes the raw table directly and one scheduled job parses it. The cache is filled after the commit, so a crash between the two leaves it old until the next reading.",
  nodes: [
    { id: "probes", icon: "device", name: "Fridge probes", role: "devices", job: "Measure temperature and door time.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "gateway", icon: "device", name: "Shop gateway", role: "resends", job: "Wraps readings in an envelope and resends until the API accepts them.", at: [1, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Ingestion API", role: "Lambda function", job: "Takes the message and appends the body as received.", at: [2, 0], cards: ["aws--lambda-web-api"] },
    { id: "topic", icon: "kafka", name: "Kafka topic", role: "by device", job: "Holds the bodies, keyed by device.", at: [3, 0], cards: ["kafka--same-key-same-partition"] },
    { id: "writer", icon: "job", name: "Raw writer", role: "consumer job", job: "Writes the text, then commits the offset. A repeat after a crash is a second raw row, which the parse job marks as duplicate.", at: [4, 0], cards: ["kafka--committed-position-stored"] },
    { id: "raw", icon: "postgres", name: "Raw deliveries", role: "text", job: "Every body exactly as the writer received it.", at: [5, 0], cards: ["postgres--pg16-json-text-copy-jsonb-binary"] },
    { id: "parser", icon: "job", name: "Parse job", role: "one per delivery", job: "Checks version, type and keys, then writes events, readings and the outcome in one transaction.", at: [5, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "tables", icon: "postgres", name: "Event tables", role: "and outcomes", job: "One row per event, one per reading, one outcome per delivery.", at: [5, 2], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "cache", icon: "cache", name: "Latest cache", role: "per probe", job: "Latest temperature per fridge and probe. The parse job writes it after the commit, only for a newer reading time.", at: [4, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "status", icon: "api", name: "Status API", role: "service", job: "Serves temperatures with the reading time behind them.", at: [3, 1], cards: ["aws--lambda-web-api"] },
    { id: "web", icon: "web", name: "Shop web app", role: "staff", job: "Shows the temperature per fridge and how old it is.", at: [2, 1], cards: ["aws--lambda-web-api"] },
    { id: "checks", icon: "job", name: "Check jobs", role: "scheduled", job: "Count rejected and held deliveries by version, and find fridges over their limit.", at: [4, 2], cards: ["aws--cloudwatch-missing-data-default"] },
    { id: "alerts", icon: "alert", name: "Alerting", role: "tells a person", job: "Sends the notice.", at: [3, 2], cards: ["aws--cloudwatch-missing-data-default"] },
  ],
  edges: [
    { from: "probes", to: "gateway", label: "values", kind: "data" },
    { from: "gateway", to: "api", label: "send", kind: "data" },
    { from: "api", to: "topic", label: "append", kind: "data" },
    { from: "topic", to: "writer", label: "read", kind: "data" },
    { from: "writer", to: "raw", label: "write", kind: "data" },
    { from: "raw", to: "parser", label: "read", kind: "data" },
    { from: "parser", to: "tables", label: "write", kind: "data" },
    { from: "parser", to: "cache", label: "latest", kind: "data" },
    { from: "cache", to: "status", label: "read", kind: "data" },
    { from: "status", to: "web", label: "show", kind: "data" },
    { from: "tables", to: "checks", label: "read", kind: "control" },
    { from: "checks", to: "alerts", label: "counts", kind: "data" },
  ],
};

export default topic;
