// P24 production board. Our design from content/claims/p24.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "secrets-and-keyless-connections",
  workflow: [
    { icon: "service", title: "Use an identity" },
    { icon: "secret", title: "Store what is left" },
    { icon: "lambda", title: "Rotate in steps" },
    { icon: "job", title: "Check each login" },
  ],
  scale: "A small setup needs less: platform identity, one secret with managed rotation, and an alarm on the loader in place of a separate connection check.",
  endsOnNodes: true,
  tiers: [
    { label: "Deploy", nodes: ["signin", "ci"] },
    { nodes: ["partner"] },
    { label: "Nightly load", nodes: ["s3", "loader"] },
    { nodes: ["engineer"] },
    { label: "Secrets", nodes: ["secrets", "rotation"] },
    { nodes: ["check", "db"] },
  ],
  nodes: [
    { id: "ci", icon: "job", name: "CI deploy job", role: "outside AWS", job: "Shows its provider's token, gets temporary credentials, and deploys the loader's new code with them.", at: [1, 0], cards: ["aws--iam-oidc-instead-of-stored-keys"] },
    { id: "partner", icon: "api", name: "Partner API", role: "payments", job: "Answers the loader's pull, which carries the partner's API key.", at: [0, 1], cards: ["aws--lambda-secrets-not-env"] },
    { id: "engineer", icon: "person", name: "Platform engineer", role: "our team", job: "Puts the partner's API key into the secret store, and the new one when the partner reissues it.", at: [3, 1], cards: ["aws--secrets-move-label"] },
    { id: "signin", icon: "service", name: "Sign-in service", role: "AWS identity", job: "Exchanges the pipeline's token for temporary credentials, if the role's trust rule allows that subject.", at: [2, 0], cards: ["aws--iam-oidc-trust-condition-needed"] },
    { id: "loader", icon: "lambda", name: "Loader function", role: "Lambda, own role", job: "Runs under its execution role: reads the secrets, pulls the day's payments, writes the raw file, then loads rows from that file keyed by payment id.", at: [1, 1], cards: ["aws--lambda-assumes-execution-role"] },
    { id: "rotation", icon: "lambda", name: "Rotation function", role: "Lambda", job: "Writes a pending password to the secret, sets it in the database, tests it, then moves the current label.", at: [2, 2], cards: ["aws--secrets-set-secret-changes-database"] },
    { id: "s3", icon: "s3", name: "Amazon S3", role: "raw files", job: "Keeps one raw file for each pull, written once.", at: [2, 1], cards: ["aws--s3-conditional-create-no-overwrite"] },
    { id: "db", icon: "postgres", name: "App database", role: "PostgreSQL", job: "Holds the payment rows, unique on payment id, and the login's password.", at: [1, 2], cards: ["aws--secrets-rotation-keeps-connections"] },
    { id: "secrets", icon: "secret", name: "Secret store", role: "versions", job: "Keeps the database password and the partner key, with labelled versions.", at: [3, 2], cards: ["aws--secrets-current-previous-pending"] },
    { id: "check", icon: "job", name: "Connection check", role: "daily", job: "Connects with each credential, even on a day with no data, and alerts on a failed sign-in, or a pending label left on a version that is not current.", at: [0, 2], cards: ["aws--secrets-pending-blocks-next-rotation"] },
  ],
  edges: [
    { from: "ci", to: "signin", label: "token", kind: "control" },
    { from: "ci", to: "loader", label: "deploy", kind: "control" },
    { from: "partner", to: "loader", label: "pull", kind: "data" },
    { from: "engineer", to: "secrets", label: "key", kind: "control" },
    { from: "loader", to: "s3", label: "file", kind: "data" },
    { from: "loader", to: "db", label: "rows", kind: "data" },
    { from: "secrets", to: "loader", label: "read", kind: "control" },
    { from: "rotation", to: "db", label: "set", kind: "control" },
    { from: "rotation", to: "secrets", label: "label", kind: "control" },
    { from: "check", to: "secrets", kind: "control" },
    { from: "check", to: "db", kind: "control" },
    { from: "check", to: "partner", kind: "control" },
  ],
};

export default topic;
