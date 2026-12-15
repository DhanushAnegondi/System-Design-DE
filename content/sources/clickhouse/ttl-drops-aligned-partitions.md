---
id: clickhouse--ttl-drops-aligned-partitions
tool: clickhouse
claim: "When the partition key matches the TTL's time column, expired partitions are dropped whole."
url: https://clickhouse.com/docs/guides/developer/ttl
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "When your partition key aligns with your TTL expression, ClickHouse can drop whole partitions at once when they expire, rather than rewriting data parts to remove expired rows."
answers: []
---
