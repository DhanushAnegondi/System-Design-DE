// G17 production board. Our design from content/claims/g17.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "customer-360",
  workflow: [
    { icon: "job", title: "Land the changes" },
    { icon: "snowflake", title: "Link and number" },
    { icon: "dynamodb", title: "Publish profiles" },
    { icon: "web", title: "One screen" },
  ],
  scale: "A small setup needs less: one database, a nightly full regroup and no profile store.",
  endsOnNodes: true,
  // The tier order is the phone's reading order.
  tiers: [
    { label: "Load", nodes: ["loaders", "sources"] },
    { label: "Snowflake", nodes: ["raw", "task", "tables"] },
    { label: "Publish", nodes: ["store", "publisher"] },
    { label: "Support", nodes: ["web", "api"] },
    { label: "Analysts", nodes: ["analysts"] },
    { label: "Watch", nodes: ["alerts"] },
  ],
  nodes: [
    { id: "sources", icon: "database", name: "Source apps", role: "five of them", job: "CRM, shop, app, billing and support, each with its own ids.", at: [0, 0], cards: ["snowflake--stream-append-only-type"] },
    { id: "loaders", icon: "job", name: "Loader jobs", role: "versioned rows", job: "Append inserts, updates and deletes, each with a version, and stamp the load time.", at: [0, 1], cards: ["snowflake--stream-append-only-type"] },
    { id: "raw", icon: "snowflake", name: "Raw table", role: "append only", job: "Holds every change row and its load time. An append-only stream marks the new ones.", at: [1, 1], cards: ["snowflake--stream-append-only-type"] },
    { id: "task", icon: "job", name: "Resolve task", role: "Snowflake task", job: "Calls one procedure: cleans, links, numbers and writes the result in one transaction.", at: [1, 2], cards: ["snowflake--task-explicit-transaction"] },
    { id: "tables", icon: "snowflake", name: "Identity tables", role: "ids and golden", job: "Records, identifiers, identity map, customer ids, golden record, conflicts, outbox and finished batches.", at: [2, 2], cards: ["snowflake--constraints-not-enforced"] },
    { id: "publisher", icon: "job", name: "Publisher job", role: "reads the outbox", job: "Writes each outbox row to the profile store, then records the batch as done.", at: [2, 0], cards: ["aws--dynamodb-putitem-replaces"] },
    { id: "store", icon: "dynamodb", name: "DynamoDB store", role: "profiles", job: "One item per customer id: a profile, an alias or a removal marker, with its batch number. Lookup items map a hashed source key, email or verified phone to customer ids.", at: [4, 0], cards: ["aws--dynamodb-attribute-not-exists"] },
    { id: "api", icon: "api", name: "Profile API", role: "reads one item", job: "Finds the customer ids for an email, phone or source key through the lookup items, then reads each profile, alias or removal marker, with strongly consistent reads.", at: [5, 0], cards: ["aws--dynamodb-consistentread-latest"] },
    { id: "web", icon: "web", name: "Support web app", role: "one screen", job: "Shows the support agent the customer's profile.", at: [5, 1], cards: ["aws--dynamodb-putitem-replaces"] },
    { id: "analysts", icon: "person", name: "Analysts", role: "masked views", job: "Query identity and golden tables through masked views, read only. They can also look up a source record in the identity map here.", at: [4, 2], cards: ["snowflake--dynamic-masking-at-query-time"] },
    { id: "alerts", icon: "alert", name: "Alerting", role: "ages and sizes", job: "Reads from Snowflake the task's run history (age of its last success), the age of unfinished batches, group sizes, conflicts and each source's newest load time.", at: [0, 2], cards: ["snowflake--task-suspend-after-failures", "snowflake--alter-task-suspend-finishes-current-run"] },
  ],
  // The order matters to the router.
  edges: [
    { from: "loaders", to: "raw", label: "append", kind: "data" },
    { from: "api", to: "web", kind: "data" },
    { from: "publisher", to: "tables", label: "done", kind: "control" },
    { from: "tables", to: "analysts", kind: "data" },
    { from: "tables", to: "task", kind: "data" },
    { from: "tables", to: "publisher", kind: "data" },
    { from: "task", to: "tables", kind: "data" },
    { from: "raw", to: "task", kind: "data" },
    { from: "tables", to: "alerts", kind: "control" },
    { from: "publisher", to: "store", kind: "data" },
    { from: "store", to: "api", kind: "data" },
    { from: "raw", to: "alerts", kind: "control" },
    { from: "sources", to: "loaders", kind: "data" },
  ],
};
export default topic;
