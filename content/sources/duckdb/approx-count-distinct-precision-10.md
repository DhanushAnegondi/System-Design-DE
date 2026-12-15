---
id: duckdb--approx-count-distinct-precision-10
tool: duckdb
claim: "In DuckDB 2.0.1, approx_count_distinct uses a HyperLogLog of precision 10, so 2 to the power 10 = 1,024 registers."
url: https://github.com/duckdb/duckdb/blob/v2.0.1/extension/core_functions/aggregate/distributive/approx_count.cpp
version: "2.0.1"
fetched: 2026-12-15
quote: "namespace { using ApproxCountDistinctHLL = HyperLogLogP<10>; struct ApproxDistinctCountState {"
answers: []
---
