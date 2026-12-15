// P32 production board. Our design from content/claims/p32.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "hyperloglog-distinct-counts",
  workflow: [
    { icon: "api", title: "Log app opens" },
    { icon: "job", title: "Sketch each day" },
    { icon: "snowflake", title: "Store the sketches" },
    { icon: "api", title: "Merge any range" },
  ],
  scale: "A small setup needs less: an exact distinct count over a few million rows a day is cheap. Store sketches once weeks and months must come from days without reading the events again.",
  endsOnNodes: true,
  tiers: [
    { label: "Product", nodes: ["app", "api"] },
    { label: "Events", nodes: ["events"] },
    { label: "Jobs", nodes: ["sketcher", "check"] },
    { label: "Sketches", nodes: ["sketches"] },
    { label: "Readers", nodes: ["uniques", "dash"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Rider app", role: "app opens", job: "Sends an event with the rider's id and country each time the app opens.", at: [0, 1], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Event API", role: "writes events", job: "Appends each app open to the events table.", at: [1, 1], cards: ["aws--lambda-web-api"] },
    { id: "events", icon: "snowflake", name: "Events table", role: "every app open", job: "Holds every open, kept for rebuilding a day's sketch and for exact checks.", at: [2, 1], cards: ["snowflake--hll-daily-states-by-month"] },
    { id: "sketcher", icon: "job", name: "Daily sketch job", role: "one sketch a day", job: "After a day closes, builds one sketch per country from that day's events and replaces that day's rows.", at: [3, 1], cards: ["snowflake--hll-accumulate-combine"] },
    { id: "check", icon: "job", name: "Check job", role: "alerts only", job: "Each day counts one country exactly and alerts when the sketch is off by more than 1.63%. It writes nothing.", at: [3, 2], cards: ["snowflake--hll-average-relative-error"] },
    { id: "sketches", icon: "snowflake", name: "Sketch table", role: "country, day, sketch", job: "One row per country and day; a week or month is a merge of its days.", at: [4, 1], cards: ["snowflake--hll-daily-states-by-month"] },
    { id: "uniques", icon: "api", name: "Uniques API", role: "merges on request", job: "Merges the sketches of the asked range and countries, then estimates. It never adds counts.", at: [5, 1], cards: ["snowflake--hll-accumulate-combine"] },
    { id: "dash", icon: "web", name: "Dashboards", role: "daily, weekly, monthly", job: "Shows unique riders per country and range, read from the uniques API.", at: [6, 1], cards: ["aws--lambda-web-api"] },
  ],
  // The order is part of the drawing: the layout routes arrows in turn.
  edges: [
    { from: "app", to: "api", kind: "data" },
    { from: "api", to: "events", kind: "data" },
    { from: "events", to: "sketcher", kind: "data" },
    { from: "sketcher", to: "sketches", kind: "data" },
    { from: "events", to: "check", kind: "control" },
    { from: "sketches", to: "check", kind: "control" },
    { from: "sketches", to: "uniques", kind: "data" },
    { from: "uniques", to: "dash", kind: "data" },
  ],
};

export default topic;
