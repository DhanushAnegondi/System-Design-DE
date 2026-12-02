import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "metrics-on-a-model",
  workflow: [
    { icon: "postgres", title: "Load one row per account per month" },
    { icon: "store", title: "Write the metric down once" },
    { icon: "api", title: "Serve every reader from it" },
    { icon: "job", title: "Compare it with the table" },
  ],
  scale:
    "A small setup keeps one SQL view per metric in the warehouse, with its tests, and no extra service.",
  nodes: [
    { id: "web", icon: "web", name: "SaaS web app", role: "customers", job: "Sends seat and plan changes to the billing API.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "billing", icon: "api", name: "Billing API", role: "service", job: "Writes accounts, seats and plans.", at: [1, 0], cards: ["aws--lambda-web-api"] },
    { id: "appdb", icon: "postgres", name: "App database", role: "PostgreSQL", job: "Holds accounts, seats and plans.", at: [1, 1], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "extract", icon: "job", name: "Extract job", role: "changed rows", job: "Copies changed rows out of the app database.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "staging", icon: "database", name: "Staging", role: "in warehouse", job: "Holds the copied rows until they are modelled.", at: [0, 2], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "monthjob", icon: "job", name: "Month-end job", role: "scheduled", job: "Writes the dimension rows, and one fact row per account per month end.", at: [1, 2], cards: ["azure--measure-semi-additive-periods"] },
    { id: "mart", icon: "database", name: "MRR fact", role: "and dimensions", job: "fct_mrr_month and its dimensions.", at: [2, 2], cards: ["azure--measure-semi-additive-periods"] },
    { id: "repo", icon: "store", name: "Metric repository", role: "definitions", job: "Holds each definition, its version and its owner.", at: [2, 0], cards: ["dbt--semantic-layer-central-definitions"] },
    { id: "ci", icon: "job", name: "CI deploy job", role: "tests, deploys", job: "Tests a changed definition and deploys it with its version.", at: [3, 0], cards: ["dbt--semantic-layer-central-definitions"] },
    { id: "layer", icon: "service", name: "Semantic layer", role: "definitions", job: "Turns a metric request into a query on the warehouse.", at: [3, 1], cards: ["dbt--semantic-layer-central-definitions"] },
    { id: "api", icon: "api", name: "Metrics API", role: "service", job: "Looks in the cache first, and on a miss asks the semantic layer and keeps the result by metric version, filters and grain.", at: [4, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "cache", icon: "cache", name: "Result cache", role: "by version", job: "Results keyed by metric version, filters and grain.", at: [5, 1], cards: ["aws--elasticache-lazy-loading"] },
    { id: "dashboards", icon: "web", name: "Dashboards", role: "web apps", job: "The finance and product web apps. They ask for metrics and write nothing.", at: [4, 0], cards: ["aws--lambda-web-api"] },
    { id: "reconcile", icon: "job", name: "Reconcile job", role: "scheduled", job: "Compares metric results with the fact, per month and per plan.", at: [3, 2], cards: ["azure--measure-semi-additive-periods"] },
    { id: "results", icon: "postgres", name: "Check results", role: "every run", job: "One row per comparison, so a missing run shows.", at: [4, 2], cards: ["postgres--pg16-transaction-atomic"] },
  ],
  edges: [
    { from: "web", to: "billing", label: "changes", kind: "data" },
    { from: "billing", to: "appdb", label: "write", kind: "data" },
    { from: "appdb", to: "extract", label: "read", kind: "data" },
    { from: "extract", to: "staging", label: "write", kind: "data" },
    { from: "staging", to: "monthjob", label: "read", kind: "data" },
    { from: "monthjob", to: "mart", label: "write", kind: "data" },
    { from: "repo", to: "ci", label: "read", kind: "control" },
    { from: "ci", to: "layer", label: "deploy", kind: "control" },
    { from: "mart", to: "layer", label: "rows", kind: "data" },
    { from: "layer", to: "api", label: "figures", kind: "data" },
    { from: "api", to: "cache", label: "fill", kind: "data" },
    { from: "api", to: "dashboards", label: "figures", kind: "data" },
    { from: "mart", to: "reconcile", label: "read", kind: "control" },
    { from: "layer", to: "reconcile", label: "read", kind: "control" },
    { from: "reconcile", to: "results", label: "record", kind: "data" },
  ],
};

export default topic;
