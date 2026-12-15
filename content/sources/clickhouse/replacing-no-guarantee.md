---
id: clickhouse--replacing-no-guarantee
tool: clickhouse
claim: "ReplacingMergeTree does not guarantee there are no duplicates, and OPTIMIZE is costly."
url: https://clickhouse.com/docs/engines/table-engines/mergetree-family/replacingmergetree
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "do not count on using it, because the OPTIMIZE query will read and write a large amount of data. Thus, ReplacingMergeTree is suitable for clearing out duplicate data in the background in order to save space, but it does not guarantee the absence of duplicates."
answers: []
---
