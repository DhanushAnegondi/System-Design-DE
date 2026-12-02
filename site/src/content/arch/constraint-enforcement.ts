// P28 production board. Our design from content/claims/p28.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "constraint-enforcement",
  workflow: [
    { icon: "api", title: "Send rows" },
    { icon: "postgres", title: "Check each write" },
    { icon: "job", title: "Set bad rows aside" },
    { icon: "alert", title: "Watch the rejects" },
  ],
  scale: "A small setup needs less: constraints on the table and a failed load that pages a person. Add quarantine when one bad row delaying the rest costs more than a partial batch.",
  endsOnNodes: true,
  tiers: [
    { label: "Sources", nodes: ["files", "rider"] },
    { label: "Writers", nodes: ["receive", "api"] },
    // The load job sits with the database it reads and writes: beside the other writers its two arrows cross theirs.
    { label: "Store and load", nodes: ["db", "load"] },
    { label: "Readers", nodes: ["ops", "check", "report"] },
  ],
  nodes: [
    { id: "files", icon: "store", name: "Partner files", role: "ride batches", job: "Deliver rides in batches, each with its own batch id.", at: [0, 0], cards: ["postgres--pg16-transaction-bundles-steps"] },
    { id: "receive", icon: "job", name: "Receive job", role: "stages as text", job: "Writes each delivery once, as text, under its batch id. The key on batch id and row number refuses a second copy.", at: [1, 0], cards: ["postgres--primary-key-unique-not-null"] },
    { id: "load", icon: "job", name: "Load job", role: "one transaction", job: "Reads the staged batch and writes rides and rejects together, so a crash leaves neither half. Checks that staged rows equal inserted, repeats and rejected.", at: [2, 1], cards: ["postgres--pg16-transaction-bundles-steps"] },
    { id: "rider", icon: "web", name: "Rider app", role: "single rides", job: "Sends one ride at a time.", at: [0, 2], cards: ["postgres--pg16-check-not-null-immediate"] },
    { id: "api", icon: "api", name: "Ride API", role: "same rules", job: "Writes single rides into the same table, so the same constraints apply.", at: [1, 2], cards: ["postgres--pg16-check-not-null-immediate"] },
    { id: "db", icon: "postgres", name: "App database", role: "rides and rejects", job: "Holds the rides with their constraints, the staged batches and the rejected rows with their reasons.", at: [2, 2], cards: ["postgres--pg16-check-not-null-immediate"] },
    { id: "check", icon: "job", name: "Check job", role: "alerts", job: "Reads only: alerts on the reject share and age, duplicates and a batch that never came.", at: [3, 1], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "report", icon: "web", name: "Finance app", role: "revenue report", job: "Reads the rides and writes nothing.", at: [3, 2], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "ops", icon: "web", name: "Operator app", role: "works rejects", job: "Shows rejected rows. The operator records the fix and asks for the batch to be replayed.", at: [3, 0], cards: ["postgres--pg16-two-selects-differ"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn, and this one leaves no two arrows crossing.
  edges: [
    { from: "db", to: "check", kind: "control" },
    { from: "load", to: "db", kind: "data" },
    { from: "db", to: "load", kind: "data" },
    // No word on this arrow: it would sit on the receive job's line.
    { from: "receive", to: "db", kind: "data" },
    { from: "files", to: "receive", label: "file", kind: "data" },
    { from: "ops", to: "db", kind: "control" },
    { from: "db", to: "report", kind: "data" },
    { from: "rider", to: "api", label: "ride", kind: "data" },
    { from: "api", to: "db", kind: "data" },
  ],
};

export default topic;
