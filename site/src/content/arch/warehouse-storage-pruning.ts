// E4 production board. Our design from content/claims/e4.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "warehouse-storage-pruning",
  workflow: [
    { icon: "postgres", title: "Save a ride" },
    { icon: "function", title: "Load a closed day" },
    { icon: "snowflake", title: "Skip and read" },
    { icon: "alert", title: "Watch the scans" },
  ],
  scale: "A small table needs less: load order alone, with no clustering key to pay for or watch.",
  endsOnNodes: true,
  // This order inside each tier is the phone's: it crosses no wires.
  tiers: [
    { label: "Product", nodes: ["app", "api", "db"] },
    { label: "Load", nodes: ["load"] },
    { label: "Snowflake", nodes: ["recluster", "rides", "views"] },
    { label: "Readers", nodes: ["support", "dash", "cache"] },
    { label: "Watch", nodes: ["alerts", "check"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Rider web app", role: "rides", job: "Sends the start and end of each ride.", at: [0, 0], cards: ["snowflake--partitioned-by-load-order"] },
    { id: "api", icon: "api", name: "Ride API", role: "saves rides", job: "Writes the ride rows to the app database.", at: [0, 1], cards: ["snowflake--partitioned-by-load-order"] },
    { id: "db", icon: "postgres", name: "App database", role: "PostgreSQL", job: "Holds the rides the product works with.", at: [1, 1], cards: ["snowflake--partitioned-by-load-order"] },
    { id: "load", icon: "function", name: "Load job", role: "a function", job: "Reads the closed day's rides and loads one day at a time, in date order.", at: [2, 1], cards: ["snowflake--partitioned-by-load-order"] },
    { id: "recluster", icon: "snowflake", name: "Reclustering service", role: "only with a key", job: "Snowflake's Automatic Clustering: when a clustering key is set, reads rides and writes new micro-partitions of it.",at: [3, 0], cards: ["snowflake--reclustering-new-micro-partitions"] },
    { id: "rides", icon: "snowflake", name: "rides table", role: "in Snowflake", job: "Every ride, stored as micro-partitions with a range kept for each column.", at: [3, 1], cards: ["snowflake--micro-partition-value-ranges"] },
    { id: "views", icon: "snowflake", name: "Account usage views", role: "scans and credits", job: "Snowflake's usage telemetry: query history (scanned and total micro-partitions) and clustering history (credits).", at: [3, 2], cards: ["snowflake--query-history-partitions-scanned", "snowflake--clustering-history-credits"] },
    { id: "dash", icon: "api", name: "Dashboard API", role: "one day", job: "Looks in the cache first; on a miss reads one day of rides and stores the totals.", at: [4, 0], cards: ["snowflake--micro-partition-value-ranges"] },
    { id: "cache", icon: "cache", name: "Cache", role: "day totals", job: "Holds the day totals the Dashboard API stores, and returns them to it.", at: [5, 0], cards: ["snowflake--result-reuse-conditions"] },
    { id: "support", icon: "api", name: "Support API", role: "one rider", job: "Reads one rider's trips.", at: [4, 1], cards: ["snowflake--search-access-path"] },
    { id: "check", icon: "job", name: "Check job", role: "scheduled", job: "Reads scanned of total and clustering credits from the account usage views.", at: [4, 2], cards: ["snowflake--query-history-latency", "snowflake--clustering-history-latency"] },
    { id: "alerts", icon: "alert", name: "Alerting", role: "on a rise", job: "Tells the team when scanned of total or credits rise.", at: [5, 2], cards: ["snowflake--clustering-history-credits"] },
  ],
  // The order matters to the router. Each arrow points the way the data moves.
  edges: [
    { from: "app", to: "api", label: "rides", kind: "data" },
    { from: "api", to: "db", kind: "data" },
    { from: "db", to: "load", kind: "data" },
    { from: "load", to: "rides", kind: "data" },
    // No word on the read or return twin: it would sit across the other line or the cache. The node's job says it.
    { from: "rides", to: "recluster", kind: "data" },
    { from: "recluster", to: "rides", label: "rewrite", kind: "data" },
    { from: "rides", to: "dash", kind: "data" },
    { from: "rides", to: "support", kind: "data" },
    { from: "dash", to: "cache", label: "fill", kind: "data" },
    { from: "cache", to: "dash", kind: "data" },
    { from: "views", to: "check", label: "usage", kind: "control" },
    { from: "check", to: "alerts", kind: "control" },
  ],
};

export default topic;
