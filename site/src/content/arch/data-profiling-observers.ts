// P29 production board. Our design from content/claims/p29.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "data-profiling-observers",
  workflow: [
    { icon: "job", title: "Stage the batch" },
    { icon: "postgres", title: "Profile and gate" },
    { icon: "web", title: "Publish or hold" },
    { icon: "alert", title: "Watch for gaps" },
  ],
  scale: "A small setup needs less: the two functions, the calendar query and one person who answers holds. Add the offline observer when slow drift has cost you something.",
  endsOnNodes: true,
  tiers: [
    { label: "Product", nodes: ["rider", "api", "appdb"] },
    { label: "Jobs", nodes: ["publish", "export"] },
    // The observer sits with the database it reads and writes: elsewhere its two arrows cross the readers'. The database
    // comes first so that on a phone the operator's arrow into it does not cut the check job's arrow out of it.
    { label: "Store", nodes: ["db", "observer"] },
    { label: "Readers", nodes: ["ops", "check", "report"] },
  ],
  nodes: [
    { id: "rider", icon: "web", name: "Rider app", role: "ride events", job: "Records each ride as it ends.", at: [0, 0], cards: ["postgres--pg16-transaction-bundles-steps"] },
    { id: "api", icon: "api", name: "Ride API", role: "writes rides", job: "Writes each finished ride into the ride database.", at: [0, 1], cards: ["postgres--pg16-transaction-bundles-steps"] },
    { id: "appdb", icon: "postgres", name: "Ride database", role: "live rides", job: "Holds the rides as the product records them.", at: [0, 2], cards: ["postgres--pg16-transaction-bundles-steps"] },
    { id: "export", icon: "job", name: "Export job", role: "one batch a day", job: "Reads a finished day and stages it under the day's lock, with a new batch id and the day's next version. It is the source here, so it alone numbers versions. Then asks the publish job to run.", at: [1, 2], cards: ["postgres--pg16-advisory-xact-lock-waits"] },
    { id: "publish", icon: "job", name: "Publish job", role: "the gate", job: "Runs publish for each batch the export job names: profile, rules, then rides and statuses in one transaction.", at: [1, 0], cards: ["postgres--pg16-advisory-locks-not-enforced"] },
    { id: "db", icon: "postgres", name: "Reporting database", role: "stage and rides", job: "Holds staged rows, published rides, profiles, overrides, observer results and the calendar of expected days.", at: [2, 2], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "ops", icon: "web", name: "Operator app", role: "answers holds", job: "Shows held batches. A named person adds an override for one batch and rule, then asks for publish to run again.", at: [3, 0], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "observer", icon: "job", name: "Observer job", role: "offline profiles", job: "Profiles published days later and stores its results in a table of its own.", at: [2, 1], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "check", icon: "job", name: "Check job", role: "alerts only", job: "Reads batches, rides, profiles and the calendar, and alerts on waiting, missing and changed days.", at: [3, 1], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "report", icon: "web", name: "Finance app", role: "revenue report", job: "Reads the published rides and writes nothing.", at: [3, 2], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn, and this one leaves no two arrows crossing.
  edges: [
    // The export job tells the publish job which batch it staged.
    { from: "export", to: "publish", kind: "control" },
    { from: "db", to: "check", kind: "control" },
    { from: "observer", to: "db", kind: "data" },
    { from: "db", to: "observer", kind: "data" },
    // No word on this arrow: it would sit on the export job's line.
    { from: "publish", to: "db", kind: "data" },
    { from: "export", to: "db", kind: "data" },
    { from: "appdb", to: "export", label: "day", kind: "data" },
    { from: "ops", to: "db", kind: "control" },
    { from: "db", to: "report", kind: "data" },
    { from: "rider", to: "api", label: "ride", kind: "data" },
    { from: "api", to: "appdb", kind: "data" },
  ],
};

export default topic;
