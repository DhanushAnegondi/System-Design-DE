// G12 production board. Our design from content/claims/g12.md; the whole flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "revenue-table-quality-gate",
  workflow: [
    { icon: "api", title: "Close the day" },
    { icon: "job", title: "Build an attempt" },
    { icon: "job", title: "Pass six checks" },
    { icon: "postgres", title: "Publish once" },
  ],
  scale: "A small team can run one script on a schedule: build, gate and publish in a single run, with approvals kept in a table.",
  endsOnNodes: true,
  tiers: [
    { label: "Billing", nodes: ["ledger"] },
    { label: "Build", nodes: ["build", "staging"] },
    { label: "Gate", nodes: ["gate"] },
    { label: "Storage", nodes: ["revenue"] },
    { label: "Publish", nodes: ["publisher", "approver"] },
    { label: "Read and watch", nodes: ["finance", "watch"] },
  ],
  nodes: [
    { id: "ledger", icon: "api", name: "Billing service", role: "closes the day", job: "Closes each day and writes its manifest and control totals per revision, from two separate queries on its ledger. A correction is a new revision, never a change.", at: [0, 1], cards: ["postgres--integer-bigint-range"] },
    { id: "build", icon: "job", name: "Build job", role: "one attempt", job: "Reads the day's lines from the ledger and writes them to staging under a new attempt id. Staged rows of an attempt are written once.", at: [1, 0], cards: ["postgres--float-use-numeric-for-money"] },
    { id: "staging", icon: "database", name: "Staging tables", role: "never read by finance", job: "Hold each attempt's lines apart from the published day. A failed attempt stays here as evidence.", at: [2, 0], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "gate", icon: "job", name: "Gate job", role: "six checks", job: "Compares staging with the manifest and the control totals, read from the revenue database, and writes six results, each a count of failing items. Results are written once per attempt.", at: [2, 1], cards: ["postgres--is-not-true-false-or-unknown"] },
    { id: "revenue", icon: "postgres", name: "Revenue database", role: "PostgreSQL", job: "Holds billing's manifest and control totals, the results, approvals, publications, revenue_daily, the outbox and the reviews. Only the publisher's role writes revenue_daily and publications.", at: [3, 1], cards: ["snowflake--constraints-not-enforced"] },
    { id: "publisher", icon: "job", name: "Publish job", role: "one transaction", job: "Publishes only when six results are zero, the revision is newer, and a restatement has an approval for the current revision. Copies the control totals the gate matched. Its relay tells consumers.", at: [4, 1], cards: ["postgres--pg19-read-committed-recheck-where"] },
    { id: "approver", icon: "web", name: "Approval app", role: "restatements", job: "Shows the difference per currency, read with the published revision in one statement, and stores an approval that names the attempt and the revision it replaces.", at: [4, 2], cards: ["postgres--pg19-read-committed-query-snapshot"] },
    { id: "finance", icon: "web", name: "Finance app", role: "dashboard", job: "Reads revenue_daily at 06:00. A day not yet published shows as not published, never a part or a zero.", at: [3, 0], cards: ["postgres--numeric-for-money"] },
    { id: "watch", icon: "alert", name: "Watch jobs", role: "deadline, settlement", job: "The deadline check reads publications and pages on-call. The settlement check reads the provider's file and revenue_daily and reports a difference.", at: [4, 0], cards: ["postgres--pg16-comparison-with-null"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "ledger", to: "build", kind: "data" },
    { from: "build", to: "staging", kind: "data" },
    { from: "staging", to: "gate", kind: "data" },
    { from: "ledger", to: "gate", kind: "data" },
    { from: "gate", to: "revenue", kind: "data" },
    { from: "publisher", to: "revenue", kind: "data" },
    { from: "approver", to: "revenue", kind: "data" },
    { from: "revenue", to: "finance", kind: "data" },
    { from: "revenue", to: "watch", kind: "control" },
  ],
};

export default topic;
