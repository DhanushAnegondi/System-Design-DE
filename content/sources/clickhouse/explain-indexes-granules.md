---
id: clickhouse--explain-indexes-granules
tool: clickhouse
claim: "EXPLAIN with indexes = 1 shows the parts and granules each index keeps, with two caches off."
url: https://clickhouse.com/docs/sql-reference/statements/explain
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "indexes - Shows used indexes, the number of filtered parts and the number of filtered granules for every index applied. Default: 0. Supported for MergeTree tables. Starting from ClickHouse >= v25.9, this statement only shows reasonable output when used with SETTINGS use_query_condition_cache = 0, use_skip_indexes_on_data_read = 0."
answers: []
---
