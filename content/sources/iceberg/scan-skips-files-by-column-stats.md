---
id: iceberg--scan-skips-files-by-column-stats
tool: iceberg
claim: "After partition filtering, column counts and bounds in manifests eliminate data files that cannot match."
url: "https://iceberg.apache.org/docs/latest/performance/#data-filtering"
version: "latest (1.12.0)"
fetched: 2026-11-25
quote: "Next, column-level value counts, null counts, lower bounds, and upper bounds are used to eliminate files that cannot match the query predicate."
answers: [IC-11]
---
