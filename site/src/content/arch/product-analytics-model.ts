// G19 production board. Our design from content/claims/g19.md; the whole flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "product-analytics-model",
  workflow: [
    { icon: "device", title: "Send events" },
    { icon: "job", title: "Keep each once" },
    { icon: "database", title: "Model plays and days" },
    { icon: "web", title: "Count people once" },
  ],
  scale: "A small app needs less: one nightly SQL job that rebuilds the local days its new rows touch from the raw tables, with no collector service of its own.",
  endsOnNodes: true,
  // The tier order is the phone's reading order.
  tiers: [
    { label: "Sources", nodes: ["app", "billing", "catalogue"] },
    { label: "Land", nodes: ["collector", "raw"] },
    { label: "Model", nodes: ["build"] },
    { label: "Storage", nodes: ["warehouse"] },
    { label: "Read", nodes: ["dash", "royalty", "checks"] },
  ],
  nodes: [
    { id: "app", icon: "device", name: "Music apps", role: "phone, desktop, speaker", job: "Set each event's id once, send the time zone name with it, keep unsent events while offline and resend them unchanged.", at: [0, 0], cards: ["postgres--timestamptz-stored-utc"] },
    { id: "billing", icon: "api", name: "Billing service", role: "plan changes", job: "Sends each plan change with the instant it took effect. A partner's daily file brings some changes 1 to 5 days later.", at: [0, 1], cards: ["azure--scd2-expire-current"] },
    { id: "catalogue", icon: "api", name: "Catalogue service", role: "tracks and credits", job: "Sends track versions and each track's artist credits, with the label's weights.", at: [0, 2], cards: ["azure--bridge-table-multivalued"] },
    { id: "collector", icon: "api", name: "Event collector", role: "stamps arrival", job: "Checks each event and appends it to the raw tables with its arrival time, received_at, kept in UTC. A resent event is appended again.", at: [1, 0], cards: ["postgres--timestamptz-stored-utc"] },
    { id: "raw", icon: "database", name: "Raw event tables", role: "append, delete on erasure", job: "Hold every event and source row as loaded, with its load's load_id, repeats included, each zone name in its own column. Events are kept 13 months, an assumed period; account, plan, track and credit rows while their listener or track exists, because the dimensions are rebuilt from them. An erased listener's rows are deleted and their resends dropped.", at: [1, 1], cards: ["postgres--timestamptz-stored-utc"] },
    { id: "build", icon: "job", name: "Model build", role: "daily, 12:00 UTC", job: "Takes the loads not yet built, keeps one row per event_id and each source row once by its updated_at, gives new versions keys from a key map, and replaces the local days of both facts that new events or late listener and track rows touch, never a day older than the raw events. It records its loads as built last.", at: [2, 1], cards: ["flink--session-late-firing-bridges"] },
    { id: "warehouse", icon: "database", name: "Warehouse", role: "facts and dimensions", job: "Holds fact_play and fact_user_day partitioned by local date, the listener and track versions, and the credits bridge.", at: [3, 1], cards: ["azure--conformed-dimension"] },
    { id: "dash", icon: "web", name: "Dashboards", role: "product team", job: "Read DAU, skip rate and retention from the facts, with people counted distinct over each period.", at: [4, 0], cards: ["azure--measure-non-additive-ratios"] },
    { id: "royalty", icon: "job", name: "Royalty report job", role: "monthly", job: "Counts streams per artist with the bridge weights, at the build 8 days after the month ends. Later plays go into the next report as adjustments.", at: [4, 1], cards: ["azure--many-to-many-non-additive"] },
    { id: "checks", icon: "alert", name: "Model check", role: "wrong-answer tests", job: "After each build: every play of each load not yet checked has its fact row, each track's weights add to 1, every play sits on the version valid at its start, and no key names two versions.", at: [4, 2], cards: ["azure--star-schema-time-based-key-lookup"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "collector", kind: "data" },
    { from: "collector", to: "raw", kind: "data" },
    { from: "billing", to: "raw", kind: "data" },
    { from: "catalogue", to: "raw", kind: "data" },
    { from: "raw", to: "build", kind: "data" },
    { from: "build", to: "warehouse", kind: "data" },
    { from: "warehouse", to: "dash", kind: "data" },
    { from: "warehouse", to: "royalty", kind: "data" },
    { from: "warehouse", to: "checks", kind: "control" },
  ],
};

export default topic;
