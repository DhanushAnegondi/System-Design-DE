// The lesson's tables and code cards (content/claims/p32.md). The SQL cards print the statements the DuckDB run
// executed and the Python card prints the functions that ran, so nothing is retyped (W16).
import { CodeCard, Rows } from "@/components/page/data-blocks";
import code from "@/generated/patterns/p32-code.json";
import { capture, n } from "./scenes";

const week = capture.week;
const SQL: Record<string, string> = capture.sql;

const CAPTIONS: Record<string, string> = {
  schema: "DuckDB: the raw app opens, and one row per used register of each country's daily sketch",
  engine_daily: "Exact and DuckDB's own estimate for each country and day",
  summed_days: "The shortcut: seven daily distinct counts added up",
  engine_week: "Exact and DuckDB's estimate for the week, from every raw open",
  merge_week: "The week from the stored daily sketches alone: merge, then estimate",
};

export function Card({ step }: { step: string }) {
  if (!SQL[step]) throw new Error(`<Card step="${step}">: no card of that name`);
  return (
    <CodeCard lang="sql" caption={CAPTIONS[step]}>
      {SQL[step]}
    </CodeCard>
  );
}

export function HllCode() {
  return (
    <CodeCard lang="python" caption="Hash, place, estimate and merge, as the run used them">
      {code.code}
    </CodeCard>
  );
}

/** Relative miss as a signed percentage with one decimal. */
export const miss = (estimate: number, exact: number) => {
  const pct = ((estimate - exact) / exact) * 100;
  return `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct).toFixed(1)}%`;
};
const worst = (rows: { exact: number }[], pick: (r: (typeof week.daily)[number]) => number) =>
  Math.max(...(rows as typeof week.daily).map((r) => Math.abs(pick(r) - r.exact) / r.exact)) * 100;

export const COUNTRIES = ["PT", "ES", "FR"] as const;
const days = (c: string) => week.daily.filter((r) => r.country === c);

/** The largest miss over all 21 days, in percent with one decimal. */
export const worstOurs = Math.max(...COUNTRIES.map((c) => worst(days(c), (r) => r.ours))).toFixed(1);
export const worstEngine = Math.max(...COUNTRIES.map((c) => worst(days(c), (r) => r.engine))).toFixed(1);

export function Daily() {
  return (
    <Rows
      caption="Seven days per country, largest miss"
      rows={COUNTRIES.map((c) => {
        const exact = days(c).map((r) => r.exact);
        return {
          Country: c,
          "Riders a day": `${n(Math.min(...exact))} to ${n(Math.max(...exact))}`,
          "Our sketch": `${worst(days(c), (r) => r.ours).toFixed(1)}%`,
          DuckDB: `${worst(days(c), (r) => r.engine).toFixed(1)}%`,
        };
      })}
    />
  );
}

export function Week() {
  const all = week.all;
  return (
    <Rows
      caption="One week of riders"
      rows={[
        ...COUNTRIES.map((c) => {
          const w = week.weekly.find((r) => r.country === c)!;
          return { Country: c, "Seven days added": n(w.summed_days), Exact: n(w.exact), "Merged sketches": `${n(w.ours)} (${miss(w.ours, w.exact)})`, DuckDB: `${n(w.engine)} (${miss(w.engine, w.exact)})` };
        }),
        { Country: "all three", "Seven days added": "", Exact: n(all.exact), "Merged sketches": `${n(all.ours)} (${miss(all.ours, all.exact)})`, DuckDB: "" },
      ]}
    />
  );
}

export function Overlaps() {
  const [days2, lands] = week.overlaps;
  const row = (name: string, o: typeof days2) => ({
    Overlap: name,
    Exact: n(o.exact),
    "A + B − union": `${n(o.estimate_a)} + ${n(o.estimate_b)} − ${n(o.estimate_union)} = ${n(o.estimate)}`,
    Miss: miss(o.estimate, o.exact),
  });
  return <Rows caption="Overlaps by inclusion–exclusion, p = 14" rows={[row("PT, Monday and Sunday", days2), row("PT and ES, this week", lands)]} />;
}

/** The union's typical error in riders: 1.04 / √m of the union. */
export const unionError = (union: number) => Math.round(union * week.standard_error);

export function Engines() {
  const row = (engine: string, once: string, stored: string, accuracy: string) => ({ Engine: engine, "One query": once, "Store and merge": stored, Accuracy: accuracy });
  return (
    <Rows
      caption="Where engines expose it"
      rows={[
        row("DuckDB", "approx_count_distinct(x)", "none listed", "no argument for it"),
        row("Spark", "approx_count_distinct(x, rsd)", "hll_sketch_agg, hll_union_agg, hll_sketch_estimate", "rsd 0.05 by default"),
        row("BigQuery", "HLL_COUNT.EXTRACT of one sketch", "HLL_COUNT.INIT, HLL_COUNT.MERGE", "precision 10 to 24, 15 by default"),
        row("Snowflake", "APPROX_COUNT_DISTINCT, also called HLL", "HLL_ACCUMULATE, HLL_COMBINE, HLL_ESTIMATE", "fixed: 1.62%"),
      ]}
    />
  );
}

// Sizing from stated assumptions: 50 countries, 20 million riders active a day, 365 days, BigQuery's largest
// sketch at precision 14 (16 KiB + 30 B).
export const [COUNTRY_COUNT, DAILY_RIDERS, YEAR, MONTH] = [50, 20_000_000, 365, 30];
export const SKETCH_BYTES = 16 * 1024 + 30;
const mb = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`;

export function Sizing() {
  const sketches = COUNTRY_COUNT * YEAR;
  const row = (what: string, exact: string, sketch: string) => ({ "": what, "Exact ids": exact, Sketches: sketch });
  return (
    <Rows
      caption="A year of unique riders"
      rows={[
        row("Kept for a year", `${n(DAILY_RIDERS * YEAR)} rows`, `${n(sketches)} sketches, ${mb(sketches * SKETCH_BYTES)}`),
        row("Read for one month", `${n(DAILY_RIDERS * MONTH)} rows`, `${n(COUNTRY_COUNT * MONTH)} sketches, ${mb(COUNTRY_COUNT * MONTH * SKETCH_BYTES)}`),
        row("Error", "none", "±0.81% two times in three"),
      ]}
    />
  );
}

