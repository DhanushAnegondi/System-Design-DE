---
id: clickhouse--mv-left-table-only
tool: clickhouse
claim: "A materialized view with a join fires only on inserts to its left-most table."
url: https://clickhouse.com/docs/materialized-view/incremental-materialized-view
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "the materialized view only triggers on inserts to the source table (the left-most table in the query). Right-side tables in JOINs don't trigger updates, even if their data changes."
answers: []
---
