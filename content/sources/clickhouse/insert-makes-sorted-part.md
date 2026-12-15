---
id: clickhouse--insert-makes-sorted-part
tool: clickhouse
claim: "Each insert into a MergeTree table creates separate data parts, each sorted by the primary key."
url: https://clickhouse.com/docs/engines/table-engines/mergetree-family/mergetree
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "When data is inserted in a table, separate data parts are created and each of them is lexicographically sorted by primary key."
answers: []
---
