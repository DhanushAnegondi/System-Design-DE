// D1 production board. Our design from content/claims/d1.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "quality-dimension-checks",
  workflow: [
    { icon: "web", title: "Send the day" },
    { icon: "job", title: "Load the batch" },
    { icon: "job", title: "Run five checks" },
    { icon: "alert", title: "Tell a person" },
  ],
  scale: "A small team can load into one database, run the five queries from a scheduled script, and keep the verdicts in a table with one alert on a missing load.",
  endsOnNodes: true,
  tiers: [
    { label: "Ride app", nodes: ["app", "files"] },
    { label: "Load", nodes: ["loader"] },
    { label: "Warehouse", nodes: ["warehouse"] },
    { label: "Check", nodes: ["checker", "results"] },
    { label: "Watch", nodes: ["alert", "dash"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Ride app", role: "sends the day", job: "Sends the rides of one day as files, and a manifest that lists their ids and the row count.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "files", icon: "store", name: "Ride files", role: "and manifest", job: "Hold what the app sent. A later correction arrives as a new revision of the whole day.", at: [1, 1], cards: ["aws--s3-strong-read-after-write"] },
    { id: "loader", icon: "job", name: "Load job", role: "one transaction", job: "Reads the files and the manifest. It stores the manifest first, then in one transaction writes the rides and the load record.", at: [2, 1], cards: ["snowflake--not-null-and-check-enforced"] },
    { id: "warehouse", icon: "database", name: "Warehouse", role: "rides, load records", job: "Holds the rides, the manifest's ride ids, the station list and one load record for each day and revision.", at: [3, 1], cards: ["snowflake--constraints-not-enforced"] },
    { id: "checker", icon: "job", name: "Check job", role: "five checks", job: "Runs only when a manifest and a load record exist. Writes one verdict for each day, revision and check, all five in one transaction.", at: [3, 2], cards: ["dbt--data-test-passes-on-zero-rows"] },
    { id: "results", icon: "database", name: "Check results", role: "one row per check", job: "The verdicts and the failing counts, kept so someone can look at them.", at: [4, 2], cards: ["dbt--data-test-store-failures"] },
    { id: "alert", icon: "alert", name: "Alert job", role: "pages a person", job: "Reads the verdicts, and the load records to find a batch that never arrived by its deadline.", at: [5, 1], cards: ["dbt--source-freshness-loaded-at"] },
    { id: "dash", icon: "web", name: "Dashboard app", role: "last published day", job: "Reads the verdicts. Shows the last day that passed all five checks with its date, and the verdicts of a day that is not publishable.", at: [5, 2], cards: ["aws--lambda-web-api"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "files", kind: "data" },
    { from: "files", to: "loader", kind: "data" },
    { from: "loader", to: "warehouse", kind: "data" },
    { from: "warehouse", to: "checker", kind: "data" },
    { from: "checker", to: "results", kind: "data" },
    { from: "results", to: "dash", kind: "data" },
    { from: "results", to: "alert", kind: "control" },
    { from: "warehouse", to: "alert", kind: "control" },
  ],
};

export default topic;
