// The eight steps of the method (docs/plan/14-curriculum-v3.md section 2), each worked on the bike-share capture.
// Readers, questions, grain, history types, joins and totals come from the capture; the minutes and the physical
// layout are design choices, and the layout says it was not run.
import capture from "@/generated/modeling/bike-share.json";

// The method works the core model; the modules the explorer can add are left out here.
export type Table = "fct_ride" | "fct_bike_repair" | "dim_date" | "dim_member" | "dim_station" | "dim_bike";
export const FACTS: Table[] = ["fct_ride", "fct_bike_repair"];
export const DIMENSIONS: Table[] = ["dim_date", "dim_member", "dim_station", "dim_bike"];
export const joins = FACTS.flatMap((fact) => {
  const to = capture.tables[fact].columns.flatMap((c) => (c.references && !c.module ? [c.references as Table] : []));
  return [...new Set(to)].map((dimension) => ({ fact, dimension }));
});

export type MethodStep = {
  name: string;
  /** What the step leaves on paper. */
  output: string;
  minutes: number;
  question: string;
  check: string;
  /** Tables on the drawing, and the ones this step decides. */
  shown: Table[];
  lit: Table[];
  /** [what, written down], at most five rows. */
  notes: [string, string][];
};

const asked = capture.queries.filter((q) => !q.id.startsWith("broken_"));
const total = (id: string, column: string) => {
  const found = capture.queries.find((q) => q.id === id);
  if (!found) throw new Error(`no query ${id}`);
  const at = found.columns.indexOf(column);
  return found.rows.reduce((sum, row) => sum + Number(row[at]), 0);
};
const totals = (id: string) => `${total(id, "rides")} rides, EUR ${total(id, "revenue_eur").toFixed(2)}`;
const history = { "0": "never changes", "1": "overwrite", "2": "new version" } as const;
const everything = [...FACTS, ...DIMENSIONS];

export const STEPS: MethodStep[] = [
  {
    name: "Consumers", output: "readers and decisions", minutes: 4,
    question: "Who reads it, which decisions do they take, how fresh must it be?",
    check: "Every metric has a named reader.",
    shown: [], lit: [],
    notes: asked.slice(0, 5).map((q) => {
      const [who, decision] = q.reader.replace(/\.$/, "").split(", deciding ");
      return [who, `Decides ${decision}`];
    }),
  },
  {
    name: "Questions", output: "5 to 10 questions", minutes: 6,
    question: "Which 5 to 10 questions must the model answer?",
    check: "Each one is written in plain words before any SQL.",
    shown: [], lit: [],
    notes: asked.slice(0, 4).map((q, i) => [`Question ${i + 1}`, q.question]),
  },
  {
    name: "Processes", output: "one fact per event", minutes: 4,
    question: "Which business events produce facts?",
    check: "One process per verb: ride, repair.",
    shown: FACTS, lit: FACTS,
    notes: [["A member rides", "fct_ride"], ["A bike is repaired", "fct_bike_repair"]],
  },
  {
    name: "Grain", output: "one sentence per fact", minutes: 5,
    question: "What is one row of each fact table?",
    check: "The sentence names the row and its time.",
    shown: FACTS, lit: FACTS,
    notes: FACTS.map((fact) => [fact, capture.tables[fact].grain ?? ""]),
  },
  {
    name: "Keys", output: "keys and a bus matrix", minutes: 7,
    question: "Which keys join the facts to the dimensions they share?",
    check: "No process row in the bus matrix is empty.",
    shown: everything, lit: everything,
    notes: [
      ["Natural key", "station_id, from the source"],
      ["Surrogate key", "station_key, one per version"],
      ...FACTS.map((fact): [string, string] => [
        `${fact} joins`,
        joins.filter((j) => j.fact === fact).map((j) => j.dimension.replace("dim_", "")).join(", "),
      ]),
    ],
  },
  {
    name: "History", output: "a history rule per column", minutes: 8,
    question: "When an attribute changes, overwrite it, add a version or keep the old value beside it?",
    check: "Every descriptive column has an SCD (slowly changing dimension) type.",
    shown: everything, lit: ["dim_station", "dim_member", "dim_bike"],
    notes: (["dim_member", "dim_station", "dim_bike"] as const)
      .flatMap((name) => capture.tables[name].columns.flatMap((c): [string, string][] =>
        c.scd === "0" || c.scd === "1" || c.scd === "2" ? [[c.name, `type ${c.scd}, ${history[c.scd]}`]] : []))
      .slice(0, 5),
  },
  {
    name: "Physical", output: "layout from the filters", minutes: 6,
    question: "How should the big tables be laid out for the filters in your questions?",
    check: "The plan of each date-filtered query shows pruning.",
    shown: everything, lit: ["fct_ride"],
    notes: [
      ["Partition (proposed)", "fct_ride by month of started_at"],
      ["Order (proposed)", "index on (start_station_key, started_at); CLUSTER reorders only once"],
      ["No date filter", "station revenue still scans every ride"],
      ["Dimensions", "small, left whole"],
      ["To check", "EXPLAIN a one-month started_at filter: expect one partition"],
    ],
  },
  {
    name: "Validate", output: "a wrong-answer test", minutes: 5,
    question: "Do the queries answer, and does a broken join get caught?",
    check: "A fact row lost or matched twice fails a test.",
    shown: everything, lit: ["fct_ride", "dim_station"],
    notes: [
      ["Right join", totals("q01_station_revenue")],
      ["Join that matches every version", totals("broken_q01_station_revenue")],
      ["Test", "each ride matches exactly one version"],
      ["Second check", "joined total equals fact total"],
    ],
  },
];
