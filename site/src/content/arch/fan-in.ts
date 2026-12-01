import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "fan-in",
  workflow: [
    { icon: "airflow", title: "Load zones" },
    { icon: "snowflake", title: "Log arrivals" },
    { icon: "airflow", title: "Join at the deadline" },
    { icon: "web", title: "Report" },
  ],
  scale: "A small team can use one script that loads the four files and publishes in one go, and fails when a file is missing.",
  spread: true,
  nodes: [
    { id: "zones", icon: "job", name: "Zone export jobs", role: "four zones", job: "Each zone writes its ride day's file, then a marker that says the file is whole.", at: [0, 0], cards: ["aws--s3-single-key-atomic"] },
    { id: "files", icon: "s3", name: "Zone files", role: "one per zone", job: "Holds each zone's file and its marker.", at: [0, 1], cards: ["aws--s3-single-key-atomic"] },
    { id: "load", icon: "airflow", name: "Load task", role: "one per zone", job: "Once a marker is there, takes a new attempt number, copies the file into staging tagged with it, then marks it ready in the arrival log.", at: [1, 1], cards: ["airflow--default-waits-for-all-upstream"] },
    { id: "staging", icon: "snowflake", name: "Staging table", role: "Snowflake", job: "Rows keyed by ride day, zone, version and attempt, so a late write never lands on a newer one.", at: [1, 0], cards: ["snowflake--task-graph-waits-all-parents"] },
    { id: "arrivals", icon: "snowflake", name: "Arrival log table", role: "Snowflake", job: "One row per zone and day: the ready version and attempt. A load claims its attempt here; lower attempts and older versions are refused, and the same version with other rows is held as a conflict. A failed or refused load keeps the last good entry.", at: [1, 2], cards: ["snowflake--task-graph-waits-all-parents"] },
    { id: "registry", icon: "snowflake", name: "Zone list table", role: "who is expected", job: "The zones expected on each ride day, with the date each one opened or closed. A person keeps it. A day's list is frozen when that day is first published.", at: [3, 1], cards: ["snowflake--task-graph-waits-all-parents"] },
    { id: "join", icon: "airflow", name: "Join task", role: "every 5 minutes", job: "Every 5 minutes, takes each day whose publication lacks a ready zone, or has an older one than the newer ready version, even of a zone already included. It claims an attempt number first. Before 07:00 it publishes only a full day; from 07:00, what is ready, labelled.", at: [3, 0], cards: ["airflow--sensor-succeeds-or-times-out"] },
    { id: "totals", icon: "snowflake", name: "City totals table", role: "publish record", job: "The day's rides, zones included and missing, each zone's version and outcome, and a complete flag, replaced in one transaction, plus a record of every attempt and its answer.", at: [4, 1], cards: ["snowflake--task-graph-waits-all-parents"] },
    { id: "api", icon: "api", name: "Report API", role: "service", job: "Reads the rides with the complete flag and missing zones. On a cache miss it fills the cache with all three.", at: [5, 1], cards: ["aws--lambda-web-api"] },
    { id: "cache", icon: "cache", name: "Cache", role: "assumed 5 min", job: "Keeps the rides, complete flag and missing zones together for an assumed 5 minutes, so a rebuilt day can take that long to show.", at: [5, 2], cards: ["aws--elasticache-lazy-loading"] },
    { id: "web", icon: "web", name: "Operations web app", role: "readers", job: "Shows the rides with the note 'partial: west missing' until the day is complete.", at: [5, 0], cards: ["aws--lambda-web-api"] },
    { id: "alert", icon: "alert", name: "Alerting", role: "watches 07:00", job: "From 07:00, flags a listed zone with no ready entry and any conflict. It compares each published zone version and outcome with the latest ready version, and flags a difference older than an assumed 10 minutes.", at: [4, 2], cards: ["aws--cloudwatch-missing-data-default"] },
  ],
  edges: [
    { from: "zones", to: "files", label: "write", kind: "data" },
    { from: "files", to: "load", label: "read", kind: "data" },
    { from: "load", to: "staging", label: "rows", kind: "data", sCurve: true },
    { from: "load", to: "arrivals", label: "ready", kind: "data", sCurve: true },
    { from: "staging", to: "join", label: "rows", kind: "data", sCurve: true },
    { from: "registry", to: "join", label: "expect", kind: "control" },
    { from: "arrivals", to: "join", label: "ready", kind: "control", sCurve: true },
    { from: "join", to: "totals", label: "publish", kind: "data" },
    { from: "totals", to: "api", label: "read", kind: "data", sCurve: true },
    { from: "api", to: "cache", label: "fill", kind: "data" },
    { from: "api", to: "web", label: "show", kind: "data", sCurve: true },
    { from: "arrivals", to: "alert", label: "log", kind: "control" },
    { from: "registry", to: "alert", label: "list", kind: "control" },
    { from: "totals", to: "alert", label: "record", kind: "control" },
  ],
};

export default topic;
