---
id: clickhouse--final-reads-key-columns
tool: clickhouse
claim: "FINAL may read the primary key columns too, and costs compute and memory."
url: https://clickhouse.com/docs/reference/statements/select/from
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "Queries with FINAL may read primary key columns in addition to the columns specified in the query. FINAL requires additional compute and memory resources because the processing that normally would occur at merge time must occur in memory at the time of the query."
answers: []
---
