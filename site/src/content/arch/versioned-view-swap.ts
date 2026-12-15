import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "versioned-view-swap",
  workflow: [
    { icon: "postgres", title: "Build beside" },
    { icon: "lambda", title: "Check it" },
    { icon: "postgres", title: "Switch the view" },
    { icon: "postgres", title: "Roll back if needed" },
  ],
  scale:
    "A small setup can be one database and a script that builds, checks and swaps.",
  spread: true,
  nodes: [
    { id: "admin", icon: "web", name: "Price admin web app", role: "staff", job: "Sends a draft price list, and asks to publish or roll back.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "appdb", icon: "postgres", name: "App database", role: "draft prices", job: "Keeps draft prices and their version number.", at: [2, 2], cards: ["postgres--pg16-transaction-atomic"] },
    { id: "job", icon: "lambda", name: "Publish job", role: "a Lambda function", job: "Reads the draft, and the highest published number from the serving database. For a higher number it builds and checks the table, then switches release row and view in one transaction. A table left above the highest published number by a failed run was never read, so a rerun drops and builds it again.", at: [2, 0], cards: ["postgres--pg16-create-or-replace-view", "postgres--pg16-where-reevaluated"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "tells a person", job: "Hears of a failed check, or of a swap that gave up on the lock.", at: [3, 0], cards: ["postgres--pg16-lock-timeout"] },
    { id: "riders", icon: "web", name: "Rider web app", role: "readers", job: "Shows prices. They can be an assumed 60 seconds behind a swap.", at: [0, 2], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Pricing API", role: "service", job: "Saves drafts and starts the publish job. Reads prices and live version in one query. A roll back is one transaction on release row and view.", at: [1, 1], cards: ["aws--lambda-web-api", "postgres--pg16-transaction-atomic"] },
    { id: "serving", icon: "postgres", name: "Serving database", role: "versions, view", job: "Holds the version tables, the release row and the current_rates view.", at: [1, 0], cards: ["postgres--pg16-view-not-materialized"] },
    { id: "cache", icon: "cache", name: "Cache", role: "assumed 60 s", job: "Keeps prices and their version for an assumed 60 seconds, also after a roll back.", at: [1, 2], cards: ["aws--elasticache-lazy-loading"] },
  ],
  edges: [
    { from: "admin", to: "api", label: "draft", kind: "control" },
    { from: "api", to: "appdb", label: "save", kind: "data" },
    { from: "api", to: "job", label: "start", kind: "control" },
    { from: "appdb", to: "job", label: "read", kind: "data" },
    { from: "job", to: "serving", label: "swap", kind: "data" },
    { from: "api", to: "serving", label: "undo", kind: "control" },
    { from: "serving", to: "api", label: "read", kind: "data" },
    { from: "api", to: "cache", label: "fill", kind: "data" },
    { from: "api", to: "riders", label: "prices", kind: "data" },
    { from: "job", to: "alert", label: "alert", kind: "control" },
  ],
};

export default topic;
