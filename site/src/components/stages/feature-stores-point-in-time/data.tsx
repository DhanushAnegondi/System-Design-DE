// The lesson's tables and code cards (content/claims/f6.md). The SQL cards print the statements the DuckDB run
// executed and the Python card prints the feature and the online store that ran, so nothing is retyped (W16).
import { CodeCard, Rows } from "@/components/page/data-blocks";
import code from "@/generated/patterns/f6-code.json";
import { capture, ex, JOIN_LABEL, JOINS, n, pct, PICK, ROWS, VALUE } from "./scenes";

const SQL: Record<string, string> = capture.sql;

const CAPTIONS: Record<string, string> = {
  schema: "DuckDB: payments with their labels, every feature row, and what the scoring service logged",
  materialize: "The online store at midnight: the newest row of each card written by then",
  latest_value: "Training rows joined to the online store: the latest value",
  feast_default: "Feast's default: event time at or before the payment, so its own row counts",
  as_of_event: "Training rows as of event time: the newest row from before the payment",
  last_written: "The last row written before the payment: wrong once rows land out of order",
  as_of_created: "Training rows as of created time: of the rows already in the store, the newest by event time",
  skew_check: "Each logged read against the same join, by app version",
  freshness: "How long rows take to reach the online store",
};

export function Card({ step }: { step: string }) {
  if (!SQL[step]) throw new Error(`<Card step="${step}">: no card of that name`);
  return (
    <CodeCard lang="sql" caption={CAPTIONS[step]}>
      {SQL[step]}
    </CodeCard>
  );
}

export function FeatureCode() {
  return (
    <CodeCard lang="python" caption="The 10-minute count and the online store, as the run used them">
      {code.code}
    </CodeCard>
  );
}

/** The three joins for the walkthrough's payment. */
export function ThreeJoins() {
  return (
    <Rows
      stack={false}
      caption={`${ex.card_id}, payment at ${ex.ts}`}
      rows={JOINS.map((join) => {
        const row = ROWS[PICK[join]];
        return { Join: JOIN_LABEL[join], Count: VALUE[join], "Row of, stored": `${row.event}, ${row.created}` };
      })}
    />
  );
}

const day = (i: number) => capture.per_day[i];
/** The run's four training joins by name; the Leak table shows the walkthrough's three, the page's text Feast's default. */
export const TRAINING = Object.fromEntries(capture.training.map((t) => [t.join, t]));

/** Each join's day-1 score and rule, then that rule on what the store served on day 2. */
export function Leak() {
  return (
    <Rows
      caption="Trained on day 1, scored on day 2"
      rows={JOINS.map((join) => TRAINING[join]).map((t) => ({
        Join: JOIN_LABEL[t.join as keyof typeof PICK],
        "Day 1: AUC, rule": `${t.auc.toFixed(3)}, count ≥ ${t.rule.k}`,
        "Day 1: precision, recall": `${pct(t.rule.precision)}, ${pct(t.rule.recall)}`,
        "Day 2 served: precision, recall": `${pct(t.served.precision)}, ${pct(t.served.recall)}`,
      }))}
    />
  );
}

export function Skew() {
  return (
    <Rows
      stack={false}
      caption="Logged reads that differ from the join, by version"
      rows={capture.skew.map((s) => ({
        Version: s.app_version.slice(1),
        Reads: n(s.reads),
        Differ: `${n(s.mismatches)}, ${pct(s.mismatches / s.reads)}`,
      }))}
    />
  );
}

// Sizing from stated assumptions: 30 million cards with a row in the online store, 20 million payments a day, 180
// days kept offline, one row per payment, 36 bytes a row before compression offline, about 100 bytes an item online,
// and an online store taking 5,000 writes a second for a backfill. Loading the newest row per card online is for a
// long-lived feature; a 10-minute count needs no load.
export const [CARDS_WITH_ROW, PAYMENTS_A_DAY, DAYS_KEPT, ROW_BYTES, ITEM_BYTES, WRITES] = [30_000_000, 20_000_000, 180, 36, 100, 5_000];
const offlineRows = PAYMENTS_A_DAY * DAYS_KEPT;
const gb = (bytes: number) => `${(bytes / 1e9).toFixed(1)} GB`;

export function Sizing() {
  const row = (what: string, rows: string, size: string) => ({ "": what, Rows: rows, "Size or time": size });
  const words = (x: number) => (x >= 1e9 ? `${x / 1e9} billion` : `${x / 1e6} million`);
  return (
    <Rows
      stack={false}
      caption="One feature at card scale"
      rows={[
        row(`Offline, ${DAYS_KEPT} days`, words(offlineRows), gb(offlineRows * ROW_BYTES)),
        row("Online", words(CARDS_WITH_ROW), gb(CARDS_WITH_ROW * ITEM_BYTES)),
        row("Live writes", "", `${Math.round(PAYMENTS_A_DAY / 86_400)} a second`),
        row("Online load, newest", words(CARDS_WITH_ROW), `${((CARDS_WITH_ROW / WRITES) / 3600).toFixed(1)} hours`),
        row("Online load, all", words(offlineRows), `${((offlineRows / WRITES) / 86_400).toFixed(1)} days`),
      ]}
    />
  );
}

export const DAY1 = day(0);
export const DAY2 = day(1);
