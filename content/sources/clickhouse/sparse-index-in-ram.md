---
id: clickhouse--sparse-index-in-ram
tool: clickhouse
claim: "A sparse index may read extra rows but usually fits in memory."
url: https://clickhouse.com/docs/engines/table-engines/mergetree-family/mergetree
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "A sparse index allows extra data to be read. When reading a single range of the primary key, up to index_granularity * 2 extra rows in each data block can be read. Sparse indexes allow you to work with a very large number of table rows, because in most cases, such indexes fit in the computer's RAM."
answers: []
---
