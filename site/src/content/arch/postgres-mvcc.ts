// B1 production board. Our design from content/claims/b1.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "postgres-mvcc",
  workflow: [
    { icon: "api", title: "Write in one transaction" },
    { icon: "postgres", title: "Keep old and new" },
    { icon: "job", title: "Read one snapshot" },
    { icon: "alert", title: "Watch cleanup" },
  ],
  scale: "A small setup needs much less: one database, the report as one statement, and an alert on old open transactions.",
  endsOnNodes: true,
  tiers: [
    { label: "Requests", nodes: ["app", "api", "refunds"] },
    { label: "Database", nodes: ["db"] },
    { label: "Reporting", nodes: ["report", "store"] },
    { label: "Finance", nodes: ["finapi", "finweb"] },
    { label: "Watch", nodes: ["monitor", "alert"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Rider app", role: "web and phone", job: "Sends the end of a ride, or a refund request, to the ride API.", at: [0, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "api", icon: "api", name: "Ride API", role: "writes rides", job: "Changes the rider's credit and adds a ledger row in one transaction. Hands a refund request to the refund job.", at: [1, 0], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "refunds", icon: "job", name: "Refund job", role: "writes refunds", job: "In one transaction, records the refund under its unique refund id and changes the credit.", at: [1, 1], cards: ["postgres--pg16-unique-constraint"] },
    { id: "db", icon: "postgres", name: "PostgreSQL", role: "credit and ledger", job: "Keeps credit and ledger rows. Autovacuum, which runs inside it, cleans up old row versions.", at: [2, 0], cards: ["postgres--pg19-autovacuum-enabled-default"] },
    { id: "report", icon: "job", name: "Report job", role: "finance totals", job: "Reads in one Repeatable Read transaction, so every total comes from the same snapshot.", at: [3, 0], cards: ["postgres--pg19-repeatable-read-first-statement"] },
    { id: "store", icon: "database", name: "Report store", role: "totals and time", job: "Holds the finished totals and the time they are true for.", at: [4, 0], cards: ["postgres--pg19-mvcc-statement-snapshot"] },
    { id: "finapi", icon: "api", name: "Finance API", role: "read only", job: "Reads the report store, not the busy ride tables.", at: [5, 0], cards: ["postgres--pg19-mvcc-readers-writers"] },
    { id: "finweb", icon: "web", name: "Finance web app", role: "for the team", job: "Calls the finance API and shows the totals with their time.", at: [6, 0], cards: ["postgres--pg19-mvcc-statement-snapshot"] },
    { id: "monitor", icon: "service", name: "Monitoring job", role: "reads statistics", job: "Watches dead rows, old open transactions and transaction ID age in the statistics views.", at: [3, 1], cards: ["postgres--pg19-n-dead-tup"] },
    { id: "alert", icon: "alert", name: "On-call alerting", role: "to on call", job: "Tells the person on call before cleanup falls too far behind.", at: [4, 1], cards: ["postgres--pg19-open-transaction-blocks-vacuum"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "api", kind: "data" },
    { from: "api", to: "db", kind: "data" },
    { from: "api", to: "refunds", label: "refund", kind: "data" },
    { from: "refunds", to: "db", kind: "data" },
    { from: "db", to: "report", kind: "data" },
    { from: "report", to: "store", kind: "data" },
    { from: "store", to: "finapi", kind: "data" },
    { from: "finapi", to: "finweb", kind: "data" },
    { from: "db", to: "monitor", kind: "control" },
    { from: "monitor", to: "alert", kind: "control" },
  ],
};

export default topic;
