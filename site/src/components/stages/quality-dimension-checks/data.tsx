// The SQL, tables, failures and follow-ups of the page. Wording is content/claims/d1.md; numbers are the run's.
import { CodeCard, Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { CHECK_COUNT, DAYS_A_YEAR, RIDES_A_DAY, rowsRead } from "./rules";
import { checks, edge, sql } from "./scenes";

const n = (value: number) => value.toLocaleString("en-US");
const q = checks.queries;

type Name = keyof typeof sql;
const CAPTION: Partial<Record<Name, string>> = {
  completeness: "Completeness: listed rides that are not stored",
  uniqueness: "Uniqueness: ride ids stored more than once",
  validity: "Validity: rows where the rule is false or unknown",
  consistency: "Consistency: rides whose station is unknown",
  freshness: "Freshness: minutes from the newest ride to the load",
  schema: "The tables the queries read",
};

/** One of the SQL files the run executed, as written; CodeCard drops its comments. */
export const Sql = ({ of }: { of: Name }) => <CodeCard lang="sql" caption={CAPTION[of]}>{sql[of]}</CodeCard>;

export const Tables = () => (
  <Reveal label="Show the tables">
    <Sql of="schema" />
  </Reveal>
);

export const Validity = () => (
  <Rows
    caption="Two ways to write the rule"
    stack={false}
    rows={[
      { "Written as": "WHERE NOT (fare_cents >= 0)", "Rows counted": String(q.validity.naive_not) },
      { "Written as": "WHERE (rule) IS NOT TRUE", "Rows counted": String(q.validity.failing) },
    ]}
  />
);

type Verdicts = readonly { check: string; failing: number | null; verdict: string }[];
function says(results: Verdicts) {
  const [first, ...rest] = results;
  if (results.every((r) => r.verdict === first.verdict)) return `all five ${first.verdict}, counts left empty`;
  return `${first.check} ${first.verdict}${first.failing === null ? "" : ` with ${first.failing}`}; the other four ${rest[0].verdict}`;
}

export const Missing = () => {
  const cases = edge.cases;
  const list = [
    ["No manifest yet", cases.no_manifest],
    [`Manifest lists ${checks.batch.listed}, no rows stored`, cases.empty_batch],
    ["Manifest lists zero rides", cases.manifest_zero],
  ] as const;
  return (
    <ul>
      {list.map(([input, one]) => (
        <li key={input}>
          <strong>{input}:</strong> {says(one.results)}; day: {one.day_state}
        </li>
      ))}
    </ul>
  );
};
export const Sizes = () => (
  <>
    <p>
      <strong>Estimate.</strong> Assume {n(RIDES_A_DAY)} rides a day, and a check that reads the batch once each time it runs.
    </p>
    <Rows
      caption="Rows read in a night"
      stack={false}
      rows={[
        { "What runs": `${CHECK_COUNT} checks, 1 scan each`, "Rows read": n(rowsRead(CHECK_COUNT)) },
        { "What runs": "Validity, freshness: 2 scans", "Rows read": n(rowsRead(2)) },
        { "What runs": "Both folded: 1 pass", "Rows read": n(rowsRead(1)) },
        { "What runs": `1 check, ${DAYS_A_YEAR} days of history`, "Rows read": n(rowsRead(DAYS_A_YEAR)) },
      ]}
    />
  </>
);

export const BlockOrWarn = () => (
  <Rows
    caption="Block or warn, our choice for the rides"
    stack={false}
    rows={[
      { Check: "Completeness", "Our choice, and why": "Block. A missing ride is missing from every total." },
      { Check: "Uniqueness", "Our choice, and why": "Block. A ride stored twice is counted twice." },
      { Check: "Validity", "Our choice, and why": "Block. A negative fare lowers a total and an empty one is skipped by it." },
      { Check: "Consistency", "Our choice, and why": "Block. A join to the station list drops the ride without a word." },
      { Check: "Freshness", "Our choice, and why": `Block. Our day rule needs all five checks to pass, so a late day waits for a person. A late day can still be right, so the ${checks.limit_minutes} minute limit is ours: set it where late really means wrong.` },
    ]}
  />
);

export const DbtTests = () => (
  <Rows
    caption="dbt's four built-in tests"
    stack={false}
    rows={[
      { Test: "unique", "Helps with": "uniqueness of one column" },
      { Test: "not_null", "Helps with": "a column with no empty value" },
      { Test: "accepted_values", "Helps with": "validity: one of a list" },
      { Test: "relationships", "Helps with": "consistency: found in another table" },
    ]}
  />
);

const BROKEN = [
  [
    "The total matches and the keys do not",
    "Completeness and uniqueness are both above 0 while the row count equals the manifest's.",
    "Get a new revision from the source, or reload from the kept file. Never delete one copy before comparing the contents.",
  ],
  [
    "The load job never started",
    "There is no load record at the deadline, and the verdicts stay waiting.",
    "Run the load. The dashboard keeps the last published day, labelled with its date.",
  ],
  [
    "An empty file was loaded",
    "Completeness equals the whole manifest, and the other four verdicts read not evaluated.",
    "Fetch the file again.",
  ],
  [
    "NOT (rule) misses empty values",
    "The count of the column is below the count of rows while validity says 0.",
    "Rewrite the rule with IS NOT TRUE and rerun the batch.",
  ],
  [
    "A new station is not in the list yet",
    "Consistency jumps for one station id.",
    "Load the reference row and rerun the checks. Do not drop the rides.",
  ],
  [
    "A warning nobody acts on",
    "The same warning shows every night.",
    "Fix the data or the rule, and set the error threshold on purpose.",
  ],
] as const;

export const Failures = () => (
  <>
    {BROKEN.map(([what, notice, repair]) => (
      <Reveal key={what} label={what}>
        <p>You notice: {notice}</p>
        <p>Repair: {repair}</p>
      </Reveal>
    ))}
  </>
);

const ASKED = [
  ["The row counts match. Are we complete?", "No: compare keys, as completeness does. 300 listed and 300 stored still left 3 missing.", "Yes, 300 equals 300."],
  ["Which checks should block the load?", "Those where a wrong number reaches a bill or a decision. Warn where a person can act later, and give the warning an owner.", "All of them."],
  ["Your tests are green and the table is empty.", "A test that returns no failing rows passes on no input. Require input before judging, and call the rest not evaluated.", "Green means good."],
  ["The warehouse has a primary key, so why test uniqueness?", "Ask whether it is enforced. On standard Snowflake tables it is not, so uniqueness is a query.", "The key guarantees it."],
  ["Do the checks run before or after the day is published?", "After the load and before readers see the day, because a check that runs after publishing can only report the damage. A constraint is the exception where it is enforced.", "After, so they never slow the load."],
] as const;

export const FollowUps = () => (
  <>
    {ASKED.map(([question, strong, weak]) => (
      <Reveal key={question} label={question}>
        <p>Strong: {strong}</p>
        <p>Weak: {weak}</p>
      </Reveal>
    ))}
  </>
);
