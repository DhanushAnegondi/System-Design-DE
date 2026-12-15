---
id: clickhouse--replacing-dedup-at-merge
tool: clickhouse
claim: "ReplacingMergeTree removes duplicates only when parts merge, at an unknown time."
url: https://clickhouse.com/docs/engines/table-engines/mergetree-family/replacingmergetree
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "Data deduplication occurs only during a merge. Merging occurs in the background at an unknown time, so you can't plan for it. Some of the data may remain unprocessed."
answers: []
---
