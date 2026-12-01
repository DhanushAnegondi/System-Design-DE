---
id: flink--sql-window-agg-final-only
tool: flink
claim: "A Flink SQL window aggregation emits only a final result at the end of the window and purges state."
url: https://nightlies.apache.org/flink/flink-docs-release-2.3/docs/sql/reference/queries/window-agg/
version: "2.3"
fetched: 2026-11-29
quote: "window aggregation do not emit intermediate results but only a final result, the total aggregation at the end of the window. Moreover, window aggregations purge all intermediate state when no longer needed."
answers: [C4, C6]
---
