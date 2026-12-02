// G5 production board. Our design from content/claims/g5.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "late-clickstream-events",
  workflow: [
    { icon: "api", title: "Accept and list views" },
    { icon: "flink", title: "Count live, provisional" },
    { icon: "postgres", title: "Close from stored views" },
    { icon: "alert", title: "Watch gaps and lag" },
  ],
  scale: "A small setup has no live job: a recount every few minutes.",
  endsOnNodes: true,
  tiers: [
    { label: "Intake", nodes: ["apps", "collector", "topic"] },
    { label: "Processing", nodes: ["flink", "writer"] },
    { label: "Storage", nodes: ["db"] },
    { label: "Close", nodes: ["close"] },
    { label: "Serving", nodes: ["dash", "readers"] },
    { label: "Watch", nodes: ["monitor"] },
  ],
  nodes: [
    { id: "apps", icon: "web", name: "Web and phone apps", role: "send views", job: "Send each page view with its own event_id and the time of the view, late when the phone was offline.", at: [0, 1], cards: ["flink--event-time-on-producing-device"] },
    { id: "collector", icon: "api", name: "Collector API", role: "with rejects table", job: "Refuses a view time more than 5 minutes ahead of its clock into its rejects table. Lists the ids it accepted, per 5 minute slot.", at: [1, 1], cards: ["flink--event-time-on-producing-device"] },
    { id: "topic", icon: "kafka", name: "View topic", role: "page-viewed", job: "Holds the accepted views and the collector lists. Two jobs read it apart from each other.", at: [2, 1], cards: ["kafka--retention-hours-default"] },
    { id: "writer", icon: "job", name: "Raw event writer", role: "one row per id", job: "Saves each view, list and conflict, raises the hour's version when something changed, then moves its offset.", at: [3, 0], cards: ["kafka--consumer-commit-order-semantics"] },
    { id: "flink", icon: "flink", name: "Flink live job", role: "event time", job: "Counts each page by hour in event time and replaces one live row per page and hour on each firing.", at: [3, 1], cards: ["flink--late-firing-updates-result"] },
    { id: "db", icon: "postgres", name: "Views database", role: "PostgreSQL", job: "Holds live counts, raw views, lists, conflicts, set-aside decisions, hour status and final counts.", at: [4, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "close", icon: "job", name: "Close job", role: "writes final", job: "Reads one snapshot, checks lists against raw views, replaces the hour's final counts and sets its state.", at: [5, 1], cards: ["postgres--pg16-repeatable-read-one-snapshot"] },
    { id: "dash", icon: "api", name: "Dashboard API", role: "number and state", job: "Reads state and rows in one query. Returns the closed count with its state, or the live count as provisional.", at: [4, 0], cards: ["postgres--pg16-two-selects-differ"] },
    { id: "readers", icon: "web", name: "Product and finance app", role: "readers", job: "Shows each hour's views with provisional or final beside them, never half an hour.", at: [5, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "monitor", icon: "alert", name: "Monitor job", role: "pages a person", job: "Reads the raw writer's lag on the log, the live job's late drops and the hour status. Alerts on a missing list or a stuck hour.", at: [3, 2], cards: ["flink--late-records-dropped-metric"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "collector", to: "topic", kind: "data" },
    { from: "db", to: "dash", kind: "data" },
    { from: "apps", to: "collector", kind: "data" },
    { from: "db", to: "monitor", kind: "control" },
    { from: "topic", to: "writer", kind: "data" },
    { from: "flink", to: "monitor", kind: "control" },
    { from: "flink", to: "db", kind: "data" },
    { from: "close", to: "db", kind: "data" },
    { from: "writer", to: "db", kind: "data" },
    { from: "topic", to: "flink", kind: "data" },
    { from: "dash", to: "readers", kind: "data" },
    { from: "db", to: "close", kind: "data" },
    { from: "topic", to: "monitor", kind: "control" },
  ],
};

const kept = (id: string) => id !== "flink";

// What reads differently when there is no live job.
const WITHOUT_LIVE: Record<string, Partial<TopicArch["nodes"][number]>> = {
  topic: { job: "Holds the accepted views and the collector lists. The raw writer reads them." },
  db: { job: "Holds provisional counts, raw views, lists, conflicts, set-aside decisions, hour status and final counts." },
  close: { name: "Recount and close job", role: "every few minutes", job: "Recounts open hours as provisional every few minutes, and closes an hour from one snapshot." },
  dash: { job: "Reads state and rows in one query. Returns the closed count with its state, or the recount's provisional count." },
  monitor: { job: "Reads the raw writer's lag on the log and the hour status. Alerts on a missing list or a stuck hour.", cards: ["kafka--lag-metric-published-by-consumer"] },
};

/** The same board without the live job. It is the page's second tab, not in the index. */
export const small: TopicArch = {
  ...topic,
  slug: "late-clickstream-events-small",
  scale: "The close job also recounts the open hours every few minutes and writes them as provisional.",
  tiers: topic.tiers!.map((t) => ({ ...t, nodes: t.nodes.filter(kept) })),
  nodes: topic.nodes.filter((n) => kept(n.id)).map((n) => ({ ...n, ...WITHOUT_LIVE[n.id] })),
  edges: topic.edges.filter((e) => kept(e.from) && kept(e.to)),
};
export default topic;
