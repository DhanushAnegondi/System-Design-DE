// I2 production board. Our design from content/claims/i2.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "reliability-and-recovery",
  workflow: [
    { icon: "job", title: "Set the objective" },
    { icon: "alert", title: "Alert on the burn" },
    { icon: "database", title: "Restore beside" },
    { icon: "job", title: "Replay and cut over" },
  ],
  scale: "A small team can set the objectives in a short document, keep a raw copy and the database's own backups, run one restore drill each quarter and page on the table's age with one alarm.",
  endsOnNodes: true,
  tiers: [
    // The order of the tiers, and of the edges, is what routes with no crossing on both widths.
    { label: "Source", nodes: ["app", "appdb", "backups"] },
    { label: "Transport", nodes: ["topic"] },
    { label: "Processing", nodes: ["loader"] },
    { label: "Storage", nodes: ["live", "raw"] },
    { label: "Recovery", nodes: ["replay", "restored"] },
    { label: "Watch", nodes: ["monitor"] },
  ],
  nodes: [
    { id: "app", icon: "device", name: "Ride app", role: "writes rides", job: "Writes each ride to its database and each finished ride to the topic.", at: [0, 0], cards: ["kafka--producers-publish-events"] },
    { id: "appdb", icon: "database", name: "Ride app database", role: "RPO 5 minutes", job: "Holds the app's rides. Its objectives are a recovery point of 5 minutes and a recovery time of 1 hour, ours.", at: [0, 1], cards: ["aws--rds-logs-every-five-minutes"] },
    { id: "backups", icon: "store", name: "Backup and log files", role: "restore from here", job: "Backups and transaction logs the database writes. A point-in-time restore makes a new instance and leaves the source as it is.", at: [0, 2], cards: ["aws--rds-pitr-new-instance"] },
    { id: "topic", icon: "queue", name: "Ride topic", role: "event log", job: "Holds the rides as events. Its retention is a deadline: a replay must read before the input is removed.", at: [1, 0], cards: ["kafka--retention-is-a-read-deadline"] },
    { id: "loader", icon: "job", name: "Load job", role: "raw copy and table", job: "Reads the topic, keeps each input as received in the raw copy, and refreshes the live table every hour.", at: [2, 0], cards: ["kafka--retention-is-a-read-deadline"] },
    { id: "raw", icon: "store", name: "Raw ride files", role: "input as received", job: "The input kept as received. A derived table can lose no more than this allows, if the code that built it is kept.", at: [3, 0], cards: ["aws--rpo-definition"] },
    { id: "live", icon: "database", name: "Live revenue table", role: "what staff read", job: "Read by operations staff. In Snowflake an insert can run alongside a delete or merge that holds a lock, so stopping every writer is the safety, not a lock.", at: [3, 1], cards: ["snowflake--insert-not-blocked-by-lock"] },
    { id: "replay", icon: "job", name: "Replay job", role: "restores beside", job: "Reads the raw copy from where the last good load stopped, loads it with the fixed code, and at cutover replaces the affected days in one transaction.", at: [4, 1], cards: ["aws--restore-not-checked-antipattern"] },
    { id: "restored", icon: "database", name: "Restored revenue table", role: "checked by query", job: "A new table beside the live one. It is checked per key and per day against the raw copy before anything replaces the live data.", at: [4, 2], cards: ["aws--rds-pitr-new-instance"] },
    { id: "monitor", icon: "alert", name: "Freshness monitor job", role: "pages on-call", job: "Reads the live table's age each minute and pages on-call on a fast burn. A minute with no measurement counts as bad.", at: [3, 2], cards: ["aws--cloudwatch-missing-data-default"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "appdb", kind: "data" },
    { from: "appdb", to: "backups", kind: "control" },
    { from: "app", to: "topic", kind: "data" },
    { from: "topic", to: "loader", kind: "data" },
    { from: "loader", to: "raw", kind: "data" },
    { from: "loader", to: "live", kind: "data" },
    { from: "raw", to: "replay", kind: "data" },
    { from: "replay", to: "restored", kind: "data" },
    { from: "replay", to: "live", kind: "data", label: "cutover" },
    { from: "live", to: "monitor", kind: "control" },
  ],
};

export default topic;
