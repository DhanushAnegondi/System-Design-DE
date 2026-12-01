// G8 production board. Our design from content/claims/g8.md; the flow is not run as drawn.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "warehouse-bill-doubled",
  workflow: [
    { icon: "alert", title: "Hold with Notify monitors, suspend nothing" },
    { icon: "snowflake", title: "Read credits by service, warehouse and tag" },
    { icon: "dbt", title: "Find the flag that rebuilds three models" },
    { icon: "job", title: "Set the model setting, then the command" },
    { icon: "snowflake", title: "Prove each model's credits per key" },
  ],
  scale: "The part that fails is marked red: the nightly job's command rebuilds three models in full, so the Large warehouse runs 3.5 hours longer.",
  endsOnNodes: true,
  tiers: [
    // The order of the tiers, and of the edges, is what routes with no crossing on both widths.
    { label: "Source", nodes: ["jobrepo", "infra"] },
    { label: "Run", nodes: ["job", "tw"] },
    { label: "Watch", nodes: ["views", "monitors"] },
    { label: "People", nodes: ["oncall", "finance"] },
  ],
  nodes: [
    { id: "jobrepo", icon: "store", name: "Job repository", role: "dbt project and command", job: "Holds the dbt project and the nightly job's command. Only a change in this repository alters either.", at: [0, 0], cards: ["dbt--full-refresh-config-overrides-flag"] },
    { id: "infra", icon: "job", name: "Infrastructure job", role: "the one writer of settings", job: "Applies warehouse sizes and monitors from its own repository, under the ACCOUNTADMIN role. A change made by hand is overwritten at its next run.", at: [0, 2], cards: ["snowflake--resource-monitor-accountadmin-creates"] },
    { id: "job", icon: "dbt", name: "Nightly build job", role: "its command rebuilds in full", job: "Runs dbt each night on the transform warehouse. Since 11 November its command carries the full refresh flag, which rebuilds three incremental models for all time.", at: [1, 0], cards: ["dbt--incremental-full-refresh-rebuilds"], failing: true },
    { id: "tw", icon: "snowflake", name: "Transform warehouse", role: "Large, runs 3.5 hours longer", job: "TRANSFORM_WH, a Large warehouse at 8 credits an hour. It runs the nightly build, and its hours rose from 1.5 to 5.0.", at: [1, 1], cards: ["snowflake--warehouse-credits-per-size"] },
    { id: "views", icon: "snowflake", name: "Usage views", role: "credits per hour and query", job: "Snowflake writes them in its SNOWFLAKE database and keeps them one year. Our on-call person only reads them, and they lag from 45 minutes to 8 hours.", at: [2, 0], cards: ["snowflake--account-usage-retention-1-year", "snowflake--query-attribution-latency"] },
    { id: "monitors", icon: "snowflake", name: "Monitors and budget", role: "Notify only, Daily", job: "One monitor on Notify for each warehouse, and a budget for serverless spend. They notify and suspend nothing.", at: [2, 2], cards: ["snowflake--resource-monitor-notify-only", "snowflake--resource-monitor-use-budget"] },
    { id: "oncall", icon: "person", name: "On-call engineer", role: "reads views, gets notices", job: "Reads the usage views to find the driver and receives each monitor's notice.", at: [3, 1], cards: ["snowflake--resource-monitor-notify-non-admin"] },
    { id: "finance", icon: "person", name: "Finance analysts", role: "receive notices, own the forecast", job: "Receive each monitor's notice and keep the month's forecast provisional until two nights are back at the baseline.", at: [3, 2], cards: ["snowflake--metering-daily-credits-not-currency"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "jobrepo", to: "job", kind: "control", label: "command" },
    { from: "job", to: "tw", kind: "data", label: "runs on" },
    { from: "infra", to: "tw", kind: "control", label: "sets size" },
    { from: "infra", to: "monitors", kind: "control", label: "creates" },
    { from: "tw", to: "views", kind: "data", label: "usage" },
    { from: "tw", to: "monitors", kind: "data", label: "credits" },
    { from: "monitors", to: "oncall", kind: "control", label: "notifies" },
    { from: "views", to: "oncall", kind: "data", label: "reads" },
    { from: "monitors", to: "finance", kind: "control" },
  ],
};

export default topic;
