---
id: clickhouse--dedup-token
tool: clickhouse
claim: "With insert_deduplication_token set, ClickHouse identifies the insert by the token, not by a hash of the data."
url: https://clickhouse.com/docs/guides/developer/deduplicating-inserts-on-retries
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "insert_deduplication_token has higher priority: ClickHouse doesn't use the hash sum of the data when the token is provided."
answers: []
---
