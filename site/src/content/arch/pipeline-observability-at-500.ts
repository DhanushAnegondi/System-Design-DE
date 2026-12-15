// G14 production board. Our design from content/claims/g14.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "pipeline-observability-at-500",
  workflow: [
    { icon: "job", title: "Write what is owed" },
    { icon: "job", title: "Mark delivery" },
    { icon: "alert", title: "Group by root" },
    { icon: "alert", title: "Page by who is blocked" },
  ],
  scale: "A small team can keep the registry in one file, run the generator and the evaluator as one scheduled script, and watch it with one alarm on its heartbeat.",
  endsOnNodes: true,
  tiers: [
    // Order inside a tier is the phone's left-to-right order: chosen so every arrow finds a clear route there.
    { label: "Consumers", nodes: ["finance"] },
    { label: "Pipelines", nodes: ["scheduler", "runs"] },
    { label: "Storage", nodes: ["db"] },
    { label: "Watch", nodes: ["evaluator", "alarm", "chat"] },
    { label: "Registry", nodes: ["registry", "jobs"] },
  ],
  nodes: [
    { id: "registry", icon: "store", name: "Registry repository", role: "version control", job: "Holds each pipeline's team, tier, period and due time, and its dependencies. A change is checked for cycles and for a downstream deadline before an upstream one, and only then merges.", at: [0, 2], cards: ["postgres--primary-key-unique-not-null"] },
    { id: "jobs", icon: "job", name: "Registry and expectation jobs", role: "deploy, then generate", job: "The deploy job loads the merged registry and writes each page tier, in one transaction. The generator writes an expectation for every owed period, 48 hours ahead, and a rerun adds only missing rows.", at: [1, 2], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "scheduler", icon: "service", name: "Scheduler service", role: "starts the runs", job: "Starts each pipeline's run for its period. A run it never starts leaves nothing here, so the expectation row is what finds it.", at: [1, 1], cards: ["airflow--deadline-alert-dag-run-threshold"] },
    { id: "runs", icon: "job", name: "Pipeline jobs", role: "publish, then mark", job: "Each run publishes its data in its own store, then finishes its run row and marks the period delivered in one transaction.", at: [2, 1], cards: ["postgres--pg19-read-committed-recheck-where"] },
    { id: "db", icon: "postgres", name: "Run database", role: "PostgreSQL", job: "Holds the registry, the expectations, the run rows and the alerts. An alert is one row per root pipeline, keyed by pipeline, so an overlapping pass cannot open a second one, and a reopen overwrites the closed row. An index over the undelivered rows keeps the late search small.", at: [2, 2], cards: ["postgres--pg16-partial-index-smaller", "postgres--primary-key-unique-not-null"] },
    { id: "evaluator", icon: "alert", name: "Evaluator job", role: "one pass at a time", job: "Reads the registry and the expectations from the run database, groups late periods to their roots, writes the alerts back to it, notifies teams, pages when a pipeline has no expectation more than 12 hours ahead, and writes its own heartbeat.", at: [3, 1], cards: ["postgres--pg16-partial-index-smaller"] },
    { id: "alarm", icon: "alert", name: "Alarm service", role: "outside the pipelines", job: "Reads the evaluator's heartbeat and treats missing data as breaching, so a stopped evaluator is noticed.", at: [4, 1], cards: ["aws--cw-error-budget"] },
    { id: "chat", icon: "web", name: "Chat and pager app", role: "teams are told", job: "Page tier 1 pages the root's team. Page tiers 2 and 3 open a ticket for that team.", at: [4, 0], cards: ["azure--slo-definition"] },
    { id: "finance", icon: "web", name: "Finance dashboard app", role: "reads the revenue table", job: "Reads the daily revenue table that its feeder pipelines produce, due at 06:00.", at: [2, 0], cards: ["airflow--success-leaf-can-hide-failure"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "registry", to: "jobs", kind: "data" },
    { from: "jobs", to: "db", kind: "data" },
    { from: "scheduler", to: "runs", kind: "control" },
    { from: "runs", to: "db", kind: "data" },
    { from: "runs", to: "finance", kind: "data" },
    { from: "db", to: "evaluator", kind: "data" },
    { from: "evaluator", to: "alarm", kind: "data" },
    { from: "evaluator", to: "chat", kind: "data" },
    { from: "alarm", to: "chat", kind: "control" },
  ],
};

export default topic;



