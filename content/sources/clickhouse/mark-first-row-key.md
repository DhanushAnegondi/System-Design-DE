---
id: clickhouse--mark-first-row-key
tool: clickhouse
claim: "The primary index stores, for each granule, the key of its first row (a mark)."
url: https://clickhouse.com/docs/engines/table-engines/mergetree-family/mergetree
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "The first row of a granule is marked with the value of the primary key for the row. For each data part, ClickHouse creates an index file that stores the marks."
answers: []
---
