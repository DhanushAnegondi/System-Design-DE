// G2 production board. Our design from content/claims/g2.md; the Snowflake flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "duplicates-in-gold-table",
  workflow: [
    { icon: "job", title: "Suspend the writers" },
    { icon: "snowflake", title: "Count copies per key" },
    { icon: "job", title: "Rebuild the bad keys" },
    { icon: "alert", title: "Check every run" },
  ],
  scale: "The part that fails is marked red: the stations table holds two rows for s7.",
  endsOnNodes: true,
  tiers: [
    { label: "Intake", nodes: ["app", "load"] },
    { label: "Landing", nodes: ["silver", "stations"] },
    { label: "Processing", nodes: ["build"] },
    { label: "Storage", nodes: ["repair", "gold"] },
    { label: "Reports", nodes: ["revtask", "revenue"] },
    { label: "Watch", nodes: ["check"] },
  ],
  nodes: [
    { id: "app", icon: "database", name: "Ride app database", role: "rides and stations", job: "Holds each ride and the list of stations. The load jobs land its changes, and streams and tasks carry them to silver.", at: [0, 1], cards: ["snowflake--stream-records-dml-changes"] },
    { id: "load", icon: "job", name: "Load jobs", role: "silver and stations", job: "Write silver rides, one row per ride, and stations. The stations load added a second row for s7 where it should update by station id.", at: [1, 1], cards: ["snowflake--merge-insert-source-duplicates"] },
    { id: "silver", icon: "snowflake", name: "Silver rides table", role: "one row per ride", job: "Holds one row per ride. Streams and tasks keep it current.", at: [2, 0], cards: ["snowflake--stream-advance-on-commit"] },
    { id: "stations", icon: "snowflake", name: "Stations table", role: "two rows for s7", job: "Should hold one row per station. It holds two for s7, so every ride at s7 joins twice.", at: [2, 1], cards: ["snowflake--inner-join-row-per-match"], failing: true },
    { id: "repair", icon: "job", name: "Repair job", role: "bad keys only", job: "Reads silver, stations and gold, deletes the bad keys from gold and inserts the rebuilt rows in one transaction.", at: [4, 0], cards: ["snowflake--read-committed-statement-view"] },
    { id: "build", icon: "job", name: "Build task", role: "merge into gold", job: "Merges the changes on silver, joined to stations, into gold: inserts a new ride, updates only for a higher version.", at: [3, 1], cards: ["snowflake--merge-insert-source-duplicates"] },
    { id: "gold", icon: "snowflake", name: "Gold rides table", role: "one row per ride", job: "Holds one row per ride with its station name. A primary key is not enforced on it.", at: [4, 1], cards: ["snowflake--constraints-not-enforced"] },
    { id: "revtask", icon: "job", name: "Revenue task", role: "daily totals", job: "Reads gold and writes the daily revenue table. A statement sees only data committed before it began, so it never reads half a repair.", at: [5, 1], cards: ["snowflake--read-committed-statement-view"] },
    { id: "revenue", icon: "snowflake", name: "Daily revenue table", role: "what finance reads", job: "Holds revenue per day. It stays wrong until the affected days are rebuilt from the repaired gold.", at: [6, 1], cards: ["snowflake--stream-append-only-type"] },
    { id: "check", icon: "alert", name: "Key check job", role: "alerts on-call", job: "Counts copies per key on stations and gold, and alerts the on-call person when a key has two rows.", at: [2, 2], cards: ["dbt--data-tests-four-generic"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "load", kind: "data" },
    { from: "load", to: "silver", kind: "data" },
    { from: "load", to: "stations", kind: "data" },
    { from: "silver", to: "build", kind: "data" },
    { from: "stations", to: "build", kind: "data" },
    { from: "silver", to: "repair", kind: "data" },
    { from: "build", to: "gold", kind: "data" },
    { from: "repair", to: "gold", kind: "data" },
    { from: "gold", to: "revtask", kind: "data" },
    { from: "revtask", to: "revenue", kind: "data" },
    { from: "gold", to: "check", kind: "control" },
    { from: "stations", to: "check", kind: "control" },
  ],
};

export default topic;
