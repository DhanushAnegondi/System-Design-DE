// The captured join before and after ANALYZE, walked from the bottom scan up (content/claims/h4.md, PQ-10).
// Node names, estimates, actual rows and loops come from the capture (data/h4); the steps and words are ours.
import capture from "@/generated/patterns/h4.json";
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export type Version = "before" | "after";
export const VERSIONS: { value: Version; label: string }[] = [
  { value: "before", label: "Before ANALYZE" },
  { value: "after", label: "After ANALYZE" },
];

export type PlanJson = {
  "Node Type": string;
  "Index Name"?: string;
  "Relation Name"?: string;
  Alias?: string;
  "Plan Rows": number;
  "Actual Rows": number;
  "Actual Loops": number;
  "Rows Removed by Join Filter"?: number;
  Plans?: PlanJson[];
};

export type Role = "sort" | "join" | "rides" | "hash" | "payments";

const roleOf = (node: PlanJson): Role =>
  node["Relation Name"] ? (node["Relation Name"] as Role) : node["Node Type"] === "Sort" ? "sort" : node["Node Type"] === "Hash" ? "hash" : "join";

const n = (value: number) => value.toLocaleString("en-US");

/** The plan's nodes in the order EXPLAIN prints them: the top first, each child one level deeper. */
function walk(node: PlanJson, depth: number): { node: PlanJson; depth: number }[] {
  return [{ node, depth }, ...(node.Plans ?? []).flatMap((child) => walk(child, depth + 1))];
}

export function planOf(version: Version) {
  const plan = (version === "before" ? capture.k3 : capture.k4).plan_json as unknown as PlanJson;
  return walk(plan, 0).map(({ node, depth }) => {
    const [estimate, actual, loops] = [node["Plan Rows"], node["Actual Rows"], node["Actual Loops"]];
    const removed = node["Rows Removed by Join Filter"];
    return {
      role: roleOf(node),
      depth,
      name: node["Relation Name"] ? `${node["Node Type"]} using ${node["Index Name"]} on ${node["Relation Name"]} ${node.Alias}` : node["Node Type"],
      estimate: n(estimate),
      actual: n(actual),
      loops: loops > 1 ? `per loop, ${n(loops)} loops` : null,
      gap: estimate === actual ? "as estimated" : `${n(actual / estimate)} times the estimate`,
      off: estimate !== actual,
      removed: removed ? `${n(removed)} pairs removed by the join filter` : null,
    };
  });
}

// Going up the plan. The payments side is under a Hash node after ANALYZE, which belongs to its scan.
export const STEPS = [
  {
    at: "rides",
    reached: ["rides"],
    title: "Start at the bottom: rides",
    text: "Before ANALYZE: expected 1 ride, got 5,000. This is the first step where the two part.",
  },
  {
    at: "payments",
    reached: ["rides", "payments", "hash"],
    title: "Payments, 5,000 times over",
    text: "Before ANALYZE this scan ran 5,000 times, 5,000 rows each time: about 25,000,000 rows.",
  },
  {
    at: "join",
    reached: ["rides", "payments", "hash", "join"],
    title: "The join",
    text: "Before ANALYZE: a nested loop. It compared pairs and threw away 24,995,000 to keep 5,000.",
  },
  {
    at: "sort",
    reached: ["rides", "payments", "hash", "join", "sort"],
    title: "The sorted result",
    text: "Before ANALYZE even the top step expected 1 row and returned 5,000.",
  },
  {
    at: "after",
    reached: ["rides", "payments", "hash", "join", "sort"],
    title: "Run ANALYZE and ask again",
    text: "Day scans now expect 5,000. The join expects 1,000 of 5,000: closer, not exact. Same rows.",
  },
] as const;

const scene: Scene = {
  id: "sql-execution-performance",
  name: "One query plan, bottom up",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...STEPS.map((s) => ({ id: s.at, title: s.title, text: s.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
const PHASE = ["scans", "scans", "join", "join", "after"];
export const trace = {
  ...base,
  phases: [
    { id: "scans", label: "Scans" },
    { id: "join", label: "Join and sort" },
    { id: "after", label: "After ANALYZE" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: PHASE[i] })) as typeof base.steps,
};
