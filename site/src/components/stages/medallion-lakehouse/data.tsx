// The tables, the estimate, the failures and the follow-ups. Wording is content/claims/f2.md.
import { Rows } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import { permille, rawMegabytes } from "./rules";

const n = (value: number) => value.toLocaleString("en-US");

export const Layers = () => (
  <Rows
    caption="What each layer holds"
    rows={[
      { Layer: "Bronze, raw", Holds: "The source's rows as they arrived, in their original formats, appended over time. For the jobs that build silver, not for analysts", "In our example": "7 rows for 8 March, each with its file path" },
      { Layer: "Silver, validated", Holds: "One cleaned, typed row per record, and at least one validated, non-aggregated version of each record", "In our example": "rides_checked: 5 valid rows and 1 quarantined" },
      { Layer: "Gold, curated", Holds: "Aggregated data tailored for reports, modelled with relationships and measures. Large history stays in silver", "In our example": "daily_revenue: one row per ride day" },
    ]}
  />
);

export const Actions = () => (
  <Rows
    caption="What a Databricks expectation does with a failing row"
    rows={[
      { Action: "warn (the default)", "A failing row": "Written to the target, and metrics are collected on it", "The update": "Carries on" },
      { Action: "drop", "A failing row": "Removed before the write, and the count of dropped records is logged", "The update": "Carries on" },
      { Action: "fail", "A failing row": "Stops the update", "The update": "The update is rolled back atomically, needs manual intervention, and no metrics are recorded" },
    ]}
  />
);

export const Gates = () => (
  <Rows
    caption="Our gate at each hop"
    rows={[
      {
        Hop: "Raw files to bronze",
        Check: "The file can be read and is the expected format",
        "A failing row": "Bronze does not look at row content",
        "A failing batch": "A file that cannot be read stops the run and is listed",
      },
      {
        Hop: "Bronze to silver",
        Check: "One row per ride id, and a fare of at least 0",
        "A failing row": "Quarantined with its reason. A drop only for a row with no value",
        "A failing batch": "A quarantined share over 2% of the day's bronze rows holds the day",
      },
      {
        Hop: "Silver to gold",
        Check: "Rides equal the valid rows, revenue equals the sum of valid fares, bronze rows equal valid plus quarantined plus duplicates plus replaced copies",
        "A failing row": "None: gold holds one row for the day",
        "A failing batch": "A failing check holds the day, and gold keeps its previous version",
      },
    ]}
  />
);

export const Choices = () => (
  <Rows
    caption="Our choice first, then the other one"
    rows={[
      { Choice: "Hops", "First, when": "Three hops, raw then validated then curated: money or a deletion list is involved (ours)", "Second, when": "Two hops, raw then curated: a source that already arrives clean, at the price of no place to quarantine" },
      { Choice: "Where silver reads from", "First, when": "Bronze, at one fixed version (ours)", "Second, when": "Straight from ingestion: not recommended, a schema change or a corrupt record in the source then fails silver" },
      { Choice: "A failing row", "First, when": "Quarantine: the row is money, so it must stay findable (ours)", "Second, when": "Drop: the row has no value, and a logged count is all the record there is" },
      { Choice: "A failing batch", "First, when": "Hold the day: a high share means a rule or the source changed (ours)", "Second, when": "Fail the update: a rule has no safe row action, and a person steps in" },
    ]}
  />
);

const RIDES = 300_000;
const BYTES = 400;
const perDay = rawMegabytes(RIDES, BYTES);

export const Sizes = () => (
  <>
    <p>
      <strong>Estimated, assuming</strong> {n(RIDES)} rides a day and {BYTES} bytes per raw row. Bronze adds its own copy, whose size depends on its file format&apos;s compression.
    </p>
    <Rows
      caption="What a day, a year and a trace cost"
      rows={[
        { Quantity: "Raw files a day", Working: `${n(RIDES)} x ${BYTES} bytes`, Result: `${perDay} MB` },
        { Quantity: "Raw files a year", Working: `${perDay} x 365 = ${n(perDay * 365)} MB`, Result: `${(perDay * 365) / 1000} GB` },
        { Quantity: "Normal quarantine", Working: `0.5% of ${n(RIDES)}`, Result: `${n(permille(RIDES, 5))} rows` },
        { Quantity: "Hold limit", Working: `2% of ${n(RIDES)}`, Result: `${n(permille(RIDES, 20))} rows` },
        { Quantity: "One trace reads", Working: "one day of silver", Result: `${n(RIDES)} rows` },
      ]}
    />
  </>
);

const BROKEN = [
  [
    "Bronze typed too tightly",
    "The ingest run fails, or rows vanish at the cast.",
    "Store bronze fields loose, as string, VARIANT or binary. The new field appears in silver once its rule is added, and then silver is rerun from bronze.",
  ],
  [
    "A drop rule removes revenue rows",
    "Gold revenue is short of finance's number. The dropped rows are not in the output, and only a count is logged.",
    "Run the rule's opposite on the day's bronze rows, from the files that run read and after the same merge of copies, to list the rows. Then change the rule to quarantine.",
  ],
  [
    "Quarantine grows unseen",
    "The quarantined share is above its normal 0.5% before it reaches the limit.",
    "Alert on the share. Fix the rule (a new rule version) or get a corrected file from the source, then rerun silver for the affected days. Only rows the fix changes leave quarantine.",
  ],
  [
    "Gold built while the check failed",
    "A gold figure holds a quarantined or a doubled row.",
    "Make the check a step before the gold commit, not an expectation on gold. Then rebuild the day from silver.",
  ],
  [
    "A late file after gold published",
    "The day's input version is higher than the one gold stored.",
    "Take the file under a new path, rerun silver and gold for the day so it reopens, and show the new version.",
  ],
  [
    "A raw file is gone",
    "A trace ends at a path that does not open.",
    "Keep raw files while bronze is traceable. Erase the rider from raw files too. If Delta marks rows with deletion vectors, purge the files before vacuuming.",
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
  [
    "Why keep bronze at all?",
    "Reprocessing and audit after a rule or a bug changes. Silver can be rebuilt from it, and the trace ends there.",
    "It is the standard.",
  ],
  [
    "A check fails: drop, quarantine or fail the job?",
    "It depends on whether the row matters and whether a high count means the source changed. Quarantine the row, and hold the batch when the share is high.",
    "Always fail.",
  ],
  [
    "Does lineage tell you which rows made the number?",
    "It shows tables and columns. Row level needs provenance columns kept through silver.",
    "Yes, the catalog does that.",
  ],
  [
    "Where does the check on the total live?",
    "In a step before the gold commit, because the check must stop the publish, not report after it. A Databricks validation table does not stop downstream tables. Fabric's FAIL check blocks the views that depend on the checked one, and the checked view has already refreshed. An expectation cannot do it: a constraint cannot read silver, and expectations are not supported on a table whose day is replaced.",
    "An expectation on gold.",
  ],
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
