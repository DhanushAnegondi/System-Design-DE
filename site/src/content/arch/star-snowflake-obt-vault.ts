import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "star-snowflake-obt-vault",
  spread: true,
  workflow: [
    { icon: "web", title: "Finance asks for euros by region" },
    { icon: "postgres", title: "Lay the invoices out three ways" },
    { icon: "postgres", title: "Correct a region and count the rows" },
    { icon: "snowflake", title: "Publish a wide copy for reports" },
  ],
  scale:
    "A small team can keep the app database, one scheduled job and star tables in the same PostgreSQL, with no wide table and no cache.",
  nodes: [
    { id: "web", icon: "web", name: "Customer web app", role: "plans and seats", job: "Sends plan, seat and billing requests to the billing API.", at: [1, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Billing API", role: "service", job: "Writes accounts, subscriptions and invoices.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "appdb", icon: "postgres", name: "App database", role: "PostgreSQL", job: "Holds the app's own tables.", at: [0, 1], cards: ["azure--oltp-records-interactions"] },
    { id: "extract", icon: "job", name: "Extract job", role: "scheduled", job: "Reads new and changed rows and writes them to raw tables.", at: [0, 2], cards: ["snowflake--bulk-copy-from-files"] },
    { id: "raw", icon: "snowflake", name: "Raw tables", role: "as arrived", job: "Keeps the extracted account, plan and invoice rows.", at: [1, 2], cards: ["snowflake--bulk-copy-from-files"] },
    { id: "dimtask", icon: "snowflake", name: "Dimension task", role: "stream and task", job: "Reads the changes through a stream, writes account versions and plans, and checks for one row per row key.", at: [1, 1], cards: ["snowflake--task-explicit-transaction", "snowflake--constraints-not-enforced"] },
    { id: "dims", icon: "snowflake", name: "Account and plan", role: "dimensions", job: "One row per account version and one per plan.", at: [2, 1], cards: ["azure--scd2-version-reference"] },
    { id: "factload", icon: "snowflake", name: "Fact load job", role: "after dimensions", job: "Reads raw invoices and the dimensions, then writes each invoice with its row key.", at: [2, 2], cards: ["azure--star-schema-time-based-key-lookup"] },
    { id: "fact", icon: "snowflake", name: "fct_invoice", role: "fact table", job: "One row per invoice.", at: [3, 2], cards: ["azure--star-schema-consistent-grain"] },
    { id: "wide", icon: "snowflake", name: "Wide table", role: "dynamic table", job: "Snowflake refreshes it from the fact and dimensions: one row per invoice.", at: [4, 1], cards: ["snowflake--dynamic-table-query-and-target-lag"] },
    { id: "reports", icon: "api", name: "Reporting API", role: "service", job: "On a cache miss reads the wide table and keeps the result for an assumed 5 minutes.", at: [4, 0], cards: ["aws--elasticache-lazy-loading"] },
    { id: "cache", icon: "cache", name: "Report cache", role: "recent results", job: "Holds report results for repeat requests.", at: [3, 0], cards: ["aws--elasticache-lazy-loading"] },
    { id: "dashboard", icon: "web", name: "Finance web app", role: "dashboard", job: "Shows the totals and the time of the last refresh.", at: [5, 0], cards: ["aws--lambda-web-api"] },
    { id: "check", icon: "job", name: "Check job", role: "compares totals", job: "Compares wide table and star totals group by group, both as of the same data time. It also reads the dimensions for the star totals.", at: [4, 2], cards: ["snowflake--dynamic-table-refresh-atomic"] },
    { id: "alerts", icon: "alert", name: "Alerting", role: "tells a person", job: "Sends a notice when a group's totals differ.", at: [5, 2], cards: ["aws--lambda-web-api"] },
  ],
  edges: [
    { from: "web", to: "api", label: "send", kind: "data" },
    { from: "api", to: "appdb", label: "write", kind: "data" },
    { from: "appdb", to: "extract", label: "read", kind: "data" },
    { from: "extract", to: "raw", label: "write", kind: "data" },
    { from: "raw", to: "dimtask", label: "changes", kind: "data" },
    { from: "dimtask", to: "dims", label: "write", kind: "data" },
    { from: "raw", to: "factload", label: "read", kind: "data" },
    { from: "dims", to: "factload", label: "keys", kind: "data" },
    { from: "factload", to: "fact", label: "write", kind: "data" },
    { from: "fact", to: "wide", label: "refresh", kind: "data" },
    { from: "dims", to: "wide", label: "refresh", kind: "data" },
    { from: "wide", to: "reports", label: "read", kind: "data" },
    { from: "reports", to: "cache", label: "fill", kind: "data" },
    { from: "reports", to: "dashboard", label: "totals", kind: "data" },
    { from: "wide", to: "check", label: "read", kind: "control" },
    { from: "fact", to: "check", label: "read", kind: "control" },
    { from: "check", to: "alerts", label: "notify", kind: "control" },
  ],
};

export default topic;
