// F1 production board. Our design from content/claims/f1.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "batch-stream-or-replay",
  workflow: [
    { icon: "kafka", title: "Rides land on the topic and in raw files" },
    { icon: "job", title: "Job v1 serves the dashboard" },
    { icon: "job", title: "Job v2 replays from recorded offsets" },
    { icon: "database", title: "Each day is compared with v1 and the source" },
    { icon: "store", title: "One release step moves the view to v2" },
  ],
  scale: "A job that needs only yesterday's total each morning needs one batch load: no log to keep, no replay and no second version.",
  endsOnNodes: true,
  tiers: [
    { label: "App", nodes: ["app"] },
    { label: "Log", nodes: ["raw", "topic"] },
    { label: "Jobs", nodes: ["v2", "v1"] },
    { label: "Tables", nodes: ["t2", "t1"] },
    { label: "Serve", nodes: ["view", "dash"] },
  ],
  nodes: [
    { id: "app", icon: "service", name: "Ride app and fare service", role: "writes rides", job: "Publishes each finished ride to the topic and writes it to raw files in object storage.", at: [0, 1], cards: ["azure--lambda-batch-speed-layers"] },
    { id: "topic", icon: "kafka", name: "Kafka ride-fares topic", role: "35 days kept", job: "Events are not deleted by being read, and retention.ms, set when the topic was created, is how long they are kept.", at: [1, 0], cards: ["kafka--events-decoupled-durable-replay", "kafka--retention-is-a-read-deadline"] },
    { id: "raw", icon: "s3", name: "Raw ride files on S3", role: "older history", job: "Every ride is also written here, so days older than the topic's retention can be rebuilt from files.", at: [1, 2], cards: ["azure--kappa-mirror-long-term-storage", "azure--lambda-recompute-from-raw"] },
    { id: "v1", icon: "job", name: "v1 stream job", role: "live, writes v1 table", job: "Keeps serving and consuming during the replay, so rides that arrive meanwhile reach both versions.", at: [2, 0], cards: ["azure--kappa-single-path"] },
    { id: "v2", icon: "job", name: "v2 stream job", role: "replay, writes v2 table", job: "Reads the log from recorded start offsets, and raw files for days the log no longer holds. Sends no email or charge while replaying.", at: [2, 2], cards: ["azure--kappa-replay-recompute", "kafka--consumer-auto-offset-reset"] },
    { id: "t1", icon: "store", name: "revenue_v1 table", role: "old totals", job: "One total per ride day, written only by v1 as an upsert by day.", at: [3, 0], cards: ["kafka--external-system-limitation"] },
    { id: "t2", icon: "store", name: "revenue_v2 table", role: "provisional", job: "One total per ride day, written only by v2. The dashboard cannot read it until every closed day is compared.", at: [3, 2], cards: ["flink--event-time-consistent-if-all-arrived", "flink--late-elements-dropped-default"] },
    { id: "view", icon: "database", name: "Serving view", role: "what the dashboard reads", job: "Changed by one release step only. Pointing it at revenue_v2 from the first rebuilt day is the switch, and pointing it back is the rollback.", at: [4, 1], cards: ["azure--lambda-batch-speed-layers"] },
    { id: "dash", icon: "api", name: "Dashboard app and API", role: "reads the view", job: "Shows today's total within a minute and the correct total for past days, reading only the serving view.", at: [5, 1], cards: ["azure--lambda-batch-latency"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "topic", kind: "data", label: "rides" },
    { from: "app", to: "raw", kind: "data" },
    { from: "topic", to: "v1", kind: "data", label: "reads" },
    { from: "topic", to: "v2", kind: "data", label: "replays" },
    { from: "raw", to: "v2", kind: "control", label: "old days" },
    { from: "v1", to: "t1", kind: "data" },
    { from: "v2", to: "t2", kind: "data" },
    { from: "view", to: "t1", kind: "control", label: "points at" },
    { from: "view", to: "t2", kind: "control", label: "points at" },
    { from: "view", to: "dash", kind: "data", label: "reads" },
  ],
};

export default topic;
