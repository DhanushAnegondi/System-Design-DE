// P23 production board. Our design from content/claims/p23.md; the flow is not run.
import type { TopicArch } from "./types";

const topic: TopicArch = {
  slug: "row-and-column-access",
  workflow: [
    { icon: "api", title: "Set the zone" },
    { icon: "postgres", title: "Filter rows" },
    { icon: "job", title: "Total all zones" },
    { icon: "alert", title: "Test each role" },
  ],
  scale: "A small setup needs less: one database, the policies, and a build test that counts rides per zone as each role.",
  endsOnNodes: true,
  // Tiers run files, jobs, the access check, database, people, then the API; the check stands alone so its two reads
  // (rides, totals) do not cross the report job's. The order of nodes and of edges is part of the drawing.
  tiers: [
    { nodes: ["files"] },
    { label: "Jobs", nodes: ["report", "loader"] },
    { nodes: ["check"] },
    { label: "Database", nodes: ["totals", "staff", "rides"] },
    { label: "People", nodes: ["webapp", "admin", "analyst"] },
    { nodes: ["api"] },
  ],
  nodes: [
    { id: "webapp", icon: "web", name: "Zone web app", role: "signed-in manager", job: "Sends the signed-in manager's request to the API.", at: [4, 0], cards: ["postgres--pg16-rls-per-user-rows"] },
    { id: "analyst", icon: "web", name: "Analyst SQL app", role: "own login", job: "Reads rides under the analyst's own login; the policy limits it to the listed zones.", at: [4, 2], cards: ["postgres--pg16-rls-runs-as-querying-user"] },
    { id: "admin", icon: "web", name: "Access admin app", role: "who sees what", job: "Changes which analyst may see which zone.", at: [4, 1], cards: ["postgres--pg16-rls-runs-as-querying-user"] },
    { id: "files", icon: "store", name: "Ride files", role: "incoming", job: "Rides waiting to be loaded.", at: [0, 2], cards: ["postgres--pg16-transaction-bundles-steps"] },
    { id: "api", icon: "api", name: "Operations API", role: "one login", job: "Sets the request zone and reads, in one transaction per request.", at: [5, 2], cards: ["postgres--pg16-set-config-local"] },
    { id: "loader", icon: "job", name: "Loader job", role: "all zones", job: "Writes rides and one completion record per zone and day, in one transaction.", at: [1, 2], cards: ["postgres--pg16-on-conflict-select-columns"] },
    { id: "totals", icon: "postgres", name: "Totals table", role: "per zone, day", job: "Daily totals, with the same zone rule as the rides.", at: [3, 3], cards: ["postgres--pg16-rls-default-all-rows"] },
    { id: "rides", icon: "postgres", name: "Rides tables", role: "rides, load record", job: "Every zone's rides under row security, and the record of which zones have arrived.", at: [3, 2], cards: ["postgres--pg16-rls-default-deny"] },
    { id: "staff", icon: "postgres", name: "Staff zone table", role: "who sees what", job: "Lists each analyst's zones; the analyst's policy reads it.", at: [3, 1], cards: ["postgres--pg16-rls-subselect-race"] },
    { id: "report", icon: "job", name: "Report job", role: "bypasses rows", job: "Under one advisory lock, replaces one day's totals for completed zones and marks the rest incomplete.", at: [1, 3], cards: ["postgres--pg16-advisory-xact-lock-waits"] },
    { id: "check", icon: "job", name: "Access check job", role: "tests each role", job: "Logs in as test roles and alerts on a zone a role should not see, or zero rows where rows are expected.", at: [2, 3], cards: ["postgres--pg16-rls-silent-omission"] },
  ],
  edges: [
    { from: "rides", to: "api", label: "zone", kind: "data" },
    { from: "rides", to: "analyst", label: "listed", kind: "data" },
    { from: "totals", to: "check", kind: "control" },
    { from: "admin", to: "staff", label: "grants", kind: "control" },
    { from: "files", to: "loader", kind: "data" },
    { from: "totals", to: "api", kind: "data" },
    { from: "rides", to: "report", kind: "data" },
    { from: "webapp", to: "api", label: "request", kind: "data" },
    { from: "rides", to: "check", kind: "control" },
    { from: "loader", to: "rides", label: "write", kind: "data" },
    { from: "report", to: "totals", label: "replace", kind: "data" },
    { from: "staff", to: "rides", label: "policy", kind: "control" },
  ],
};

export default topic;
