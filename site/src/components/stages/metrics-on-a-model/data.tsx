// The computed figures the lesson names, the two definitions, and the practice's stated rows.
import { Rows } from "@/components/page/data-blocks";
import { computed, fmt, MONTHS } from "./scenes";

export function ThreeNumbers() {
  const { sum, closing, average } = computed.across_time.all;
  return (
    <>
      <Rows caption="MRR at each month end" rows={MONTHS.map((m) => ({ "month end": m.long, "MRR (EUR)": fmt(computed.months[m.key].total.mrr) }))} />
      <ul>
        <li>Every row added up: {fmt(sum)}</li>
        <li>September alone: {fmt(closing)}</li>
        <li>The average of the month ends: {fmt(average)}</li>
      </ul>
    </>
  );
}

// Our design (content/claims/m9.md claim 2). The owner is an assumption of the example.
const DEFINITIONS = [
  {
    name: "mrr",
    fields: [
      ["table and grain", "fct_mrr_month: one account at one month end"],
      ["aggregation", "sum of mrr_eur"],
      ["time column", "month_end_key"],
      ["across time", "never added across months: ask for closing or average"],
      ["filters", "none"],
      ["rounding", "2 decimals, ties away from zero"],
      ["owner", "finance (assumed)"],
    ],
  },
  {
    name: "mrr_per_paying_account",
    fields: [
      ["table and grain", "the same table"],
      ["aggregation", "total MRR divided by paying accounts, after grouping"],
      ["time column", "month_end_key"],
      ["across time", "one month end at a time"],
      ["filters", "paying means MRR above 0"],
      ["rounding", "once, on the result"],
      ["owner", "finance (assumed)"],
    ],
  },
];

export function Definitions() {
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      {DEFINITIONS.map((metric) => (
        <dl key={metric.name} className="min-w-0 rounded-md border border-edge bg-plate p-3 text-mono-sm">
          <div className="font-mono font-medium wrap-anywhere">{metric.name}</div>
          {metric.fields.map(([term, value]) => (
            <div key={term} className="mt-2">
              <dt className="font-mono text-muted-foreground">{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ))}
    </div>
  );
}

// Practice: the rows the question states (content/claims/m9.md). The answers are worked from them.
const PRACTICE = {
  "31 August": [["A", "DE", "10", "100"], ["B", "DE", "1", "50"], ["C", "FR", "4", "100"], ["D", "FR", "0", "0"]],
  "30 September": [["A", "DE", "10", "100"], ["C", "FR", "8", "200"], ["D", "FR", "0", "0"], ["E", "DE", "2", "30"]],
};

export const PracticeRows = () => (
  <>
    {Object.entries(PRACTICE).map(([month, rows]) => (
      <Rows key={month} caption={month} rows={rows.map(([account, region, seats, mrr]) => ({ account, region, seats, MRR: mrr }))} />
    ))}
  </>
);
