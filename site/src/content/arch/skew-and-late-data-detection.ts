// P31 production board. Our design from content/claims/p31.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "skew-and-late-data-detection",
  workflow: [
    { icon: "api", title: "Send events" },
    { icon: "job", title: "Close the day" },
    { icon: "job", title: "Restate late events" },
    { icon: "alert", title: "Watch holds and late" },
  ],
  scale: "A small setup needs less: one database, a close started by a schedule, and the late query. Add the station check when one sender can flood or vanish without moving the day's total much.",
  endsOnNodes: true,
  // The tier and node order is the phone drawing: this one leaves a single crossing there, none on the desk.
  tiers: [
    { label: "Product", nodes: ["docks", "api", "events"] },
    { nodes: ["calendar"] },
    { label: "Jobs", nodes: ["check", "close", "restate"] },
    { nodes: ["operator"] },
    { label: "Published", nodes: ["report", "days"] },
  ],
  nodes: [
    { id: "docks", icon: "device", name: "Docks and app", role: "ride events", job: "Dock stations and the rider app send events, each with its own id.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Event API", role: "one row per id", job: "Writes each event once: a resend with the same id is skipped.", at: [1, 1], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "events", icon: "postgres", name: "Events table", role: "every event", job: "Holds the events, the station list and the days we expect.", at: [2, 1], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "calendar", icon: "job", name: "Calendar job", role: "one day each", job: "Starts a close for every expected day, even a day with no events. It writes nothing.", at: [2, 2], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "close", icon: "job", name: "Close job", role: "publish or hold", job: "Under the day's lock, reads the event ids, judges them, then publishes them or saves a hold.", at: [3, 2], cards: ["postgres--pg16-advisory-xact-lock-waits"] },
    { id: "restate", icon: "job", name: "Restate job", role: "adds late ids", job: "Under the same lock, adds the missing ids of a closed day and raises its revision.", at: [3, 1], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "check", icon: "job", name: "Check job", role: "alerts only", job: "Reads events, stations, days and holds, and alerts. It changes nothing.", at: [3, 0], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
    { id: "days", icon: "postgres", name: "Day tables", role: "counts, ids, holds", job: "Published counts and revisions, the id list, holds and acceptances.", at: [4, 1], cards: ["postgres--pg16-advisory-xact-lock-waits"] },
    { id: "operator", icon: "web", name: "Operator app", role: "accepts a day", job: "A person records an accepted size, with who and why, then asks for a close.", at: [5, 0], cards: ["postgres--pg16-on-conflict-do-nothing"] },
    { id: "report", icon: "api", name: "Report API", role: "count and revision", job: "Reads the published count and its revision and writes nothing.", at: [5, 2], cards: ["postgres--pg16-read-committed-statement-snapshot"] },
  ],
  edges: [
    // The order is part of the drawing: the layout routes arrows in turn.
    { from: "events", to: "close", kind: "data" },
    { from: "docks", to: "api", label: "events", kind: "data" },
    { from: "operator", to: "days", kind: "data" },
    { from: "calendar", to: "close", kind: "schedule" },
    { from: "events", to: "restate", kind: "data" },
    { from: "days", to: "check", kind: "control" },
    { from: "api", to: "events", label: "write", kind: "data" },
    { from: "close", to: "days", kind: "data" },
    { from: "events", to: "check", kind: "control" },
    { from: "restate", to: "days", kind: "data" },
    { from: "days", to: "report", kind: "data" },
  ],
};

export default topic;
