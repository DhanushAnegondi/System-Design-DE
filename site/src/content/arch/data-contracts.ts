// D3 production board. Our design from content/claims/d3.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "data-contracts",
  workflow: [
    { icon: "web", title: "Seal the batch" },
    { icon: "job", title: "Check the contract" },
    { icon: "store", title: "Keep the raw copy" },
    { icon: "database", title: "Publish the day" },
  ],
  scale: "A small team can keep the contract file and one check job, and add the release check when a second consumer appears.",
  endsOnNodes: true,
  tiers: [
    { label: "Producer", nodes: ["app", "contract", "ci"] },
    { label: "Intake", nodes: ["landing", "check"] },
    { label: "Storage", nodes: ["raw"] },
    { label: "Transform", nodes: ["transform"] },
    { label: "Serving", nodes: ["table"] },
    { label: "Watch", nodes: ["monitor"] },
  ],
  nodes: [
    { id: "app", icon: "web", name: "Ride app", role: "ride records", job: "Writes each day's rides as a batch and seals it with a manifest: batch id, day, revision, contract version, count and checksum.", at: [0, 0], cards: ["avro--schema-stored-with-file"] },
    { id: "contract", icon: "store", name: "Contract repository", role: "version control", job: "Holds the agreed columns, types, meaning, owner and version. A change to it is reviewed before it ships.", at: [1, 0], cards: ["dbt--contract-enforced-true"] },
    { id: "ci", icon: "job", name: "Release check", role: "CI", job: "Reads the contract file and tests a change against replayed old and new records before release.", at: [2, 0], cards: ["dbt--contract-compares-previous-state"] },
    { id: "landing", icon: "store", name: "Landing batch files", role: "sealed, with manifest", job: "Holds each sealed batch with its manifest. The consumer reads only sealed batches.", at: [0, 1], cards: ["avro--schema-stored-with-file"] },
    { id: "check", icon: "job", name: "Contract check", role: "held or passed", job: "Reads a batch and the contract, keeps the raw copy, writes the held list and counts empty fares. An unknown version holds the whole batch.", at: [1, 1], cards: ["dbt--contract-matches-or-fails-build"] },
    { id: "raw", icon: "store", name: "Raw copy store", role: "and held list", job: "Keeps the batch bytes before any conversion, so a held batch can be replayed after the fix.", at: [2, 1], cards: ["avro--schema-stored-with-file"] },
    { id: "transform", icon: "job", name: "Transform job", role: "publishes the day", job: "Reads the raw copy and replaces the day's rows in the published table, only where the batch's revision is higher.", at: [3, 1], cards: ["dbt--contract-preflight-names-types"] },
    { id: "table", icon: "database", name: "Published table", role: "billing and dashboard", job: "Holds the published days. A held day shows as not available, never as 0 rides.", at: [4, 1], cards: ["postgres--sum-of-no-rows-is-null"] },
    { id: "monitor", icon: "alert", name: "Monitor job", role: "pages a person", job: "Takes the check's held list and its count of empty fares, and pages someone when a day stays held.", at: [1, 2], cards: ["postgres--count-skips-null-input"] },
  ],
  // The order is part of the drawing: the layout routes edges in turn.
  edges: [
    { from: "app", to: "landing", kind: "data" },
    { from: "landing", to: "check", kind: "data" },
    { from: "contract", to: "check", kind: "control" },
    { from: "contract", to: "ci", kind: "control" },
    { from: "check", to: "raw", kind: "data" },
    { from: "raw", to: "transform", kind: "data" },
    { from: "transform", to: "table", kind: "data" },
    { from: "check", to: "monitor", kind: "control" },
  ],
};

export default topic;
