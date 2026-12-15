---
id: clickhouse--non-replicated-dedup-window
tool: clickhouse
claim: "non_replicated_deduplication_window sets how many recent blocks a single-server table remembers for deduplication; 0 turns it off."
url: https://clickhouse.com/docs/reference/settings/merge-tree-settings/other
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "non_replicated_deduplication_window The number of the most recently inserted blocks in the non-replicated MergeTree table for which hash sums are stored to check for duplicates. Possible values: Any positive integer. 0 (disable deduplication)."
answers: []
---
