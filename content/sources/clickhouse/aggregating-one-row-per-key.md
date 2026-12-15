---
id: clickhouse--aggregating-one-row-per-key
tool: clickhouse
claim: "AggregatingMergeTree keeps one row of aggregate states per sorting key within a part."
url: https://clickhouse.com/docs/engines/table-engines/mergetree-family/aggregatingmergetree
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "ClickHouse replaces all rows with the same primary key (or more accurately, with the same sorting key) with a single row (within a single data part) that stores a combination of states of aggregate functions."
answers: []
---
