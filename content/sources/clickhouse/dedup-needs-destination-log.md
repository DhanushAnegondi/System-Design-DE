---
id: clickhouse--dedup-needs-destination-log
tool: clickhouse
claim: "An insert is deduplicated only in a destination table that keeps a deduplication log, a table-level setting."
url: https://clickhouse.com/docs/guides/developer/deduplicating-inserts-on-retries
version: "current docs (engine run: 26.11.20.21)"
fetched: 2026-12-15
quote: "ClickHouse deduplicates an insert only when both of the following hold: The destination table keeps a deduplication log. This is a table-level setting."
answers: []
---
