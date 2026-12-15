import { CodeCard, Rows } from "@/components/page/data-blocks";
import code from "@/generated/patterns/p33-code.json";
import { capture, frequencies, ms, quantiles, upperDigest, whole } from "./scenes";

const signed = (value: number, precision: number) => `${value < 0 ? "−" : value > 0 ? "+" : ""}${Math.abs(value).toFixed(precision)}`;

export function FrequencyError() {
  const { width, depth, bound, total, plain_max, cu_max, over_bound, sized_scan_hits, k } = frequencies;
  return (
    <p>
      Across {whole(total)} events, the {width} × {depth} grid has an εN budget of {whole(bound)} counts.
      The largest overshoot among observed keys is {plain_max} with ordinary updates and {cu_max} after merging
      conservative tables. {over_bound === 0 ? "None of the observed keys exceeded the budget." : `${whole(over_bound)} exceeded the budget.`}{" "}
      Scored by this grid, {sized_scan_hits} of the true top {k} come out in the top {k}.
    </p>
  );
}

export function Lists() {
  const [short, long] = frequencies.lists;
  return (
    <p>
      With the {frequencies.width} × {frequencies.depth} grid and {short.local_k} names per partition, the union holds{" "}
      {short.candidates} candidates and only {short.hits} of the true top {frequencies.k}. {short.missed.join(", ")} is
      inside partition A&apos;s exact top {short.local_k}, yet A&apos;s {short.local_k}-slot heap let collision-inflated keys take
      its place, so it never reaches the merge. With {long.local_k} names per partition it holds {long.candidates} candidates and all {long.hits}.
    </p>
  );
}

export function Boundary() {
  return (
    <Rows caption="At the top-20 boundary" stack={false} rows={frequencies.boundary.map((row) => ({
      Hashtag: row.tag,
      Count: row.exact,
      Estimate: row.sketch,
      Rank: `${row.exact_rank} → ${row.heap_rank ?? "out"}`,
    }))} />
  );
}

export function DigestErrors() {
  return <Rows caption="Merged digests, signed errors" rows={quantiles.rows.map((row) => ({
    "p / c": `${row.q * 100} / ${row.compression}`,
    "Exact ms": ms(row.exact),
    "Error ms": signed(row.value_error, 2),
    "Rank pp": signed(row.rank_error_pp, 4),
  }))} />;
}

export function Tail() {
  const { local, average, weighted_average, histogram, sizes } = quantiles;
  return (
    <Rows caption="Global p99 from two partitions" stack={false} rows={[
      { Method: "Exact", "p99 ms": ms(upperDigest.exact) },
      { Method: `Digest (c = ${upperDigest.compression})`, "p99 ms": ms(upperDigest.estimate) },
      { Method: `Mean of ${ms(local[0])} and ${ms(local[1])}`, "p99 ms": average.toFixed(3) },
      { Method: `Weighted by ${whole(sizes[0])} and ${whole(sizes[1])}`, "p99 ms": weighted_average.toFixed(3) },
      { Method: "Fixed buckets", "p99 ms": ms(histogram.estimate) },
    ]} />
  );
}

export function ExactOrSketch() {
  const { distinct, exact_bytes, table_bytes, worst_exact_bytes, n } = capture.sizing;
  return (
    <p>
      Sketch only when exact state is too big. The {whole(distinct)} hashtags of the example stream need{" "}
      {whole(exact_bytes)} bytes of 8-byte IDs and counts, about {whole(Math.round(exact_bytes / table_bytes))} count-min
      tables, so exact counting is fine there. If all {whole(n)} events of a minute carried different keys, exact state
      would be {worst_exact_bytes / 1e6} MB per group before hash-table overhead.
    </p>
  );
}

export function Sizing() {
  const { shards, table_bytes, wire_bytes, candidate_bytes, histogram_bytes, raw_latency_bytes, tight_width, tight_table_bytes, tight_bound, bound } = capture.sizing;
  const centroidBytes = upperDigest.centroids * 16;
  return (
    <>
      <Rows caption="Payload per group and minute" stack={false} rows={[
        { State: "Count-min grid, one partition", Bytes: whole(table_bytes) },
        { State: `Count-min grids, all ${shards}`, Bytes: whole(wire_bytes) },
        { State: "128 candidate slots, one partition", Bytes: whole(candidate_bytes) },
        { State: `${upperDigest.centroids} centroids, one digest`, Bytes: whole(centroidBytes) },
        { State: "7 histogram counters, one partition", Bytes: whole(histogram_bytes) },
      ]} />
      <p>
        Keeping every latency instead takes {raw_latency_bytes / 1e6} MB at 8 bytes a sample. Cutting the error budget
        from {whole(bound)} to {whole(tight_bound)} events widens the grid to {whole(tight_width)} columns and{" "}
        {whole(tight_table_bytes)} bytes.
      </p>
    </>
  );
}

export function Summaries() {
  return <Rows caption="Mergeable quantile summaries" stack={false} rows={[
    { Summary: "Fixed buckets", "What is bounded": "The bucket holding the answer" },
    { Summary: "t-digest", "What is bounded": "Size only; error is not" },
    { Summary: "KLL", "What is bounded": "Rank error, with high probability" },
    { Summary: "DDSketch", "What is bounded": "Relative error of the value" },
  ]} />;
}

export function PythonCode() {
  return <CodeCard lang="python" caption="Count, rank and merge in Python">{code.code}</CodeCard>;
}

export function DuckDB() {
  const engine = capture.engine;
  return <p>DuckDB {engine.version.slice(1)} returns {engine.top_hits} of {frequencies.k} exact top keys and an approximate p99 of {ms(engine.p99)} ms.</p>;
}

export function DuckSQL() {
  const { top_k, quantiles } = capture.engine.sql;
  return (
    <>
      <CodeCard lang="sql" caption="Exact top keys beside their approximate list">{top_k}</CodeCard>
      <CodeCard lang="sql" caption="Exact and approximate p99 on the same events">{quantiles}</CodeCard>
    </>
  );
}
