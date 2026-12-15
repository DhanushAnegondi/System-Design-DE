// P22 production board. Our design from content/claims/p22.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "anonymize-or-pseudonymize",
  workflow: [
    { icon: "job", title: "Tokenize" },
    { icon: "postgres", title: "Store tokens" },
    { icon: "job", title: "Count groups" },
    { icon: "api", title: "Serve the report" },
  ],
  scale: "A small setup needs less: one database, with a separate schema and role for the loader that uses the key. The lock, the block list and the release rule stay the same.",
  tiers: [
    { label: "Source", nodes: ["accounts", "export"] },
    { nodes: ["raw"] },
    { label: "Keys and erasure", nodes: ["secrets", "erasure"] },
    { label: "Tokenized store", nodes: ["loader", "tables"] },
    { label: "Release", nodes: ["release", "releasetable", "reportapi"] },
    { nodes: ["alert"] },
  ],
  nodes: [
    { id: "accounts", icon: "postgres", name: "Account database", role: "PostgreSQL", job: "Holds each rider's email, home zone and birth year.", at: [0, 0], cards: ["snowflake--quasi-identifiers-combined"] },
    { id: "export", icon: "job", name: "Export job", role: "scheduled", job: "Reads the accounts and the day's trips and writes raw files that still carry emails.", at: [0, 1], cards: ["azure--gdpr-identifiable-person"] },
    { id: "raw", icon: "store", name: "Raw files", role: "short life", job: "Keeps rows with email for a short, fixed time.", at: [1, 1], cards: ["azure--gdpr-identifiable-person"] },
    { id: "secrets", icon: "secret", name: "Secret store", role: "holds keys", job: "Holds the token keys. Only the loader and the erasure path may read them, and they compute tokens themselves, so a key never goes into SQL.", at: [1, 0], cards: ["postgres--pg16-hmac-needs-key"] },
    { id: "erasure", icon: "api", name: "Erasure API", role: "one rider", job: "Takes an email, computes its token or tokens, then in one transaction under the lock blocks them and deletes the rider's rows.", at: [2, 0], cards: ["postgres--pg16-advisory-xact-lock-waits"] },
    { id: "loader", icon: "job", name: "Tokenizing job", role: "loader", job: "Reads raw files, replaces each email with a keyed token, and writes under the shared lock, skipping blocked tokens.", at: [2, 1], cards: ["postgres--pg16-hmac-needs-key"] },
    { id: "tables", icon: "postgres", name: "Analytics tables", role: "PostgreSQL", job: "Trips by token and key version, and the block list of erased tokens.", at: [3, 1], cards: ["azure--gdpr-pseudonymized-can-be-personal"] },
    { id: "release", icon: "job", name: "Release job", role: "counts only", job: "In one statement, counts riders per group and publishes only if one key version is present and the group has at least 5.", at: [4, 0], cards: ["postgres--select-never-sees-uncommitted"] },
    { id: "releasetable", icon: "database", name: "Release table", role: "published", job: "One row per published group and period, beside a list that holds each released period once. No email and no token.", at: [4, 1], cards: ["snowflake--aggregation-minimum-group-size"] },
    { id: "reportapi", icon: "api", name: "Report API", role: "serves counts", job: "Reads the release table only, so a report cannot reach a rider's rows.", at: [4, 2], cards: ["snowflake--aggregation-minimum-group-size"] },
    { id: "alert", icon: "alert", name: "Alert job", role: "daily checks", job: "Looks for a published group under 5, rows still on the old key, and rows of blocked tokens, and tells a person.", at: [3, 2],cards: ["snowflake--aggregation-not-guaranteed"] },
  ],
  edges: [
    { from: "accounts", to: "export", label: "read", kind: "data" },
    { from: "export", to: "raw", kind: "data" },
    { from: "raw", to: "loader", kind: "data" },
    { from: "secrets", to: "loader", label: "key", kind: "control" },
    { from: "secrets", to: "erasure", label: "key", kind: "control" },
    { from: "loader", to: "tables", kind: "data" },
    { from: "tables", to: "loader", label: "blocked", kind: "control" },
    { from: "erasure", to: "tables", label: "erase", kind: "control" },
    { from: "tables", to: "release", kind: "data" },
    { from: "release", to: "releasetable", kind: "data" },
    { from: "releasetable", to: "reportapi", kind: "data" },
    { from: "tables", to: "alert", kind: "control" },
    { from: "releasetable", to: "alert", kind: "control" },
  ],
};

export default topic;
