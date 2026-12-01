// P21 production board. Our design from content/claims/p21.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "encryption-and-envelope-keys",
  workflow: [
    { icon: "job", title: "Get a data key" },
    { icon: "kms", title: "Wrapped by KMS" },
    { icon: "s3", title: "Store both" },
    { icon: "job", title: "Unwrap and read" },
  ],
  scale: "A small setup needs less: let S3 encrypt with a key you manage in KMS (SSE-KMS) and connect to the database with sslmode=verify-full. Then there is no encryption code of your own.",
  tiers: [
    { label: "Application", nodes: ["riderapp", "api", "postgres"] },
    { label: "Nightly export", nodes: ["inventory", "export"] },
    { label: "Storage", nodes: ["s3"] },
    { label: "Partner", nodes: ["partner"] },
    { label: "Keys", nodes: ["auditlog", "kms"] },
    { nodes: ["alerting"] },
  ],
  nodes: [
    { id: "riderapp", icon: "web", name: "Rider app", role: "phone app", job: "Sends each ride request to the ride API over TLS.", at: [0, 0], cards: ["aws--lambda-web-api"] },
    { id: "api", icon: "api", name: "Ride API", role: "service", job: "Writes ride rows to the database over TLS and checks the server's certificate and host name.", at: [1, 0], cards: ["postgres--pg16-verify-full-hostname"] },
    { id: "postgres", icon: "postgres", name: "Ride database", role: "PostgreSQL", job: "Holds the rides on encrypted storage, and accepts network connections only over TLS.", at: [2, 0], cards: ["postgres--pg16-hostssl-record"] },
    { id: "export", icon: "job", name: "Export job", role: "nightly", job: "Reads the day's rides over TLS, asks KMS for a data key per zone file, encrypts the file, and uploads it with its wrapped key.", at: [2, 1], cards: ["aws--kms-generate-data-key-two-copies"] },
    { id: "inventory", icon: "database", name: "Key inventory table", role: "which key", job: "One row for each stored version: object name, version, wrapping key and wrapped data key. KMS keeps no such list.", at: [1, 1], cards: ["aws--kms-does-not-track-data-keys"] },
    { id: "s3", icon: "s3", name: "Amazon S3", role: "zone files", job: "Stores one object per zone file: the wrapped data key followed by the encrypted file. Requests without TLS are denied.", at: [3, 1], cards: ["aws--s3-secure-transport"] },
    { id: "partner", icon: "job", name: "Partner job", role: "other account", job: "Fetches each object over TLS, asks KMS to decrypt its wrapped key, then decrypts the file.", at: [4, 1], cards: ["aws--kms-cross-account-both-policies"] },
    { id: "kms", icon: "kms", name: "AWS KMS", role: "key service", job: "Keeps the wrapping key. Makes data keys for the export job and decrypts wrapped keys for callers that are allowed.", at: [3, 2], cards: ["aws--kms-envelope-encryption"] },
    { id: "auditlog", icon: "store", name: "Audit log files", role: "each key use", job: "Keeps the record of each use of the key.", at: [2, 2], cards: ["aws--kms-calls-recorded-by-cloudtrail"] },
    { id: "alerting", icon: "alert", name: "Alerting", role: "tells a person", job: "Tells a person when someone tries to use a key that is pending deletion.", at: [1, 2], cards: ["aws--kms-alarm-pending-deletion"] },
  ],
  edges: [
    { from: "riderapp", to: "api", label: "TLS", kind: "data" },
    { from: "api", to: "postgres", label: "TLS", kind: "data" },
    { from: "postgres", to: "export", label: "read", kind: "data" },
    { from: "export", to: "inventory", label: "list", kind: "data" },
    { from: "export", to: "s3", label: "put", kind: "data" },
    { from: "s3", to: "partner", label: "get", kind: "data" },
    { from: "export", to: "kms", label: "new key", kind: "control" },
    { from: "partner", to: "kms", label: "unwrap", kind: "control" },
    { from: "kms", to: "auditlog", kind: "control" },
    { from: "auditlog", to: "alerting", kind: "control" },
  ],
};

export default topic;
